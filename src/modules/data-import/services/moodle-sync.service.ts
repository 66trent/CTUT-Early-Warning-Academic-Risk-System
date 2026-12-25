/**
 * Đồng bộ Moodle (docs/rules/12, docs/tich-hop-moodle.md 2b, 4). 1 lần đồng bộ đọc LẦN LƯỢT các lớp cùng
 * chế độ của 1 học kỳ; đọc xong lớp nào → bộ dữ liệu chuẩn 14 bảng (hàm thuần, chung lõi với lệnh ghép 4
 * file) → 1 đợt nhập `COURSE_DATASET` của lớp đó vào hàng đợi NGAY (Phase 18b), không chờ lớp khác. Thủ
 * công: Admin xác nhận; Tự động: tự xác nhận khi lỗi ≤ 10% và ký hiệu đã rõ (`moodle-auto.service`).
 * Lớp không đổi so với đợt nhập gần nhất bị bỏ qua; sinh viên Moodle chưa có trong EWARS đếm riêng.
 */
import { type EntityManager, In } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { MoodleCourseLink, type MoodleSeenActivity } from '@/db/entities/moodle-course-link.entity';
import { type MoodleSyncCourseStats, MoodleSyncRun } from '@/db/entities/moodle-sync-run.entity';
import { Student } from '@/db/entities/student.entity';
import { Term } from '@/db/entities/term.entity';
import { User } from '@/db/entities/user.entity';
import { ImportSource, type MoodleSyncMode, type MoodleSyncTrigger } from '@/db/enums';
import { writeAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { MOODLE_SYSTEM_USER_ID } from '@/lib/system-accounts';
import { isMoodleUnreachable, type MoodleClient } from '../moodle/client';
import { nextDepartures } from '../moodle/departures';
import { buildMoodleDataset, type MoodleDataset, type StudentResolver } from '../moodle/dataset';
import { courseFingerprint, fetchCourseLogs, fetchCourseSnapshot } from '../moodle/fetch-course';
import { type CourseSnapshot } from '../moodle/schemas';
import { DATASET_FILE_KEYS, type DatasetTables, toCsv } from '../teacher-files/dataset-files';
import {
  createImportBatch,
  fileChecksum,
  findLatestFileChecksums,
  type ImportFileInput,
} from './import-batch.service';
import { enqueueImportJob, type ImportEnqueuer } from './import-queue';
import { computeMoodleChanges } from './moodle-changes.service';
import {
  describeMoodleError,
  getMoodleClientFromEnv,
  probeMoodle,
  recordMoodleDown,
} from './moodle-connection.service';
import {
  enqueueMoodleSync,
  type MoodleDueJob,
  type MoodleDueScheduler,
  type MoodleSyncEnqueuer,
  scheduleMoodleDueJobs,
} from './moodle-queue';
import {
  discardWaitingBatches,
  notifyMoodleReview,
  OPEN_RUN_STATUSES,
  sectionsAwaitingConfirm,
} from './moodle-review.service';

const DATA_TYPE = 'COURSE_DATASET';

/** Số lớp LIÊN TIẾP không đọc được vì Moodle không trả lời → dừng cả lần đồng bộ. */
export const MAX_UNREACHABLE_COURSES = 2;

/** ID number = MSSV (không phân biệt hoa thường); trống/không khớp → email đã lưu (không suy MSSV từ email). */
export async function buildStudentResolver(): Promise<StudentResolver> {
  const rows = await (
    await getDataSource()
  )
    .getRepository(Student)
    .createQueryBuilder('s')
    .innerJoin(User, 'u', 'u.user_id = s.student_id')
    .select(['s.student_id AS mssv', 'u.email AS email'])
    .getRawMany<{ mssv: string; email: string | null }>();
  const byId = new Map(rows.map((r) => [r.mssv.toUpperCase(), r.mssv]));
  const byEmail = new Map(rows.filter((r) => r.email).map((r) => [r.email!.toLowerCase(), r.mssv]));
  return (user) =>
    byId.get(user.idnumber.trim().toUpperCase()) ??
    byEmail.get(user.email.trim().toLowerCase()) ??
    null;
}

// ── Tạo lần đồng bộ ─────────────────────────────────────────────────────────────────────

export interface CreateSyncRunInput {
  termId: string;
  trigger: MoodleSyncTrigger;
  mode: MoodleSyncMode;
  requestedBy: string;
  /** NULL = mọi khóa đã bật cùng chế độ. */
  linkIds: string[] | null;
}

/** Tạo lần đồng bộ `QUEUED`. Admin bấm (`MANUAL`) → Audit Log `MOODLE_SYNC_REQUESTED`. */
export async function createSyncRun(input: CreateSyncRunInput, courses: number): Promise<string> {
  return (await getDataSource()).transaction(async (em: EntityManager) => {
    const saved = await em.save(
      em.create(MoodleSyncRun, {
        ...input,
        status: 'QUEUED',
        batchIds: {},
        stats: { courses: [], total: courses },
        errorMessage: null,
        heartbeatAt: null,
        finishedAt: null,
      }),
    );
    if (input.trigger === 'MANUAL') {
      await writeAuditLog(
        {
          actorId: input.requestedBy,
          action: 'MOODLE_SYNC_REQUESTED',
          targetType: 'MoodleSyncRun',
          targetId: saved.id,
          detail: { termId: input.termId, trigger: input.trigger, mode: input.mode, courses },
        },
        em,
      );
    }
    return saved.id;
  });
}

/** Lớp đã nằm trong lần đồng bộ chưa xong cùng chế độ (`RUNNING` chỉ tính với Thủ công). */
async function linksInOpenRuns(
  termId: string,
  mode: MoodleSyncMode,
  all: readonly string[],
): Promise<Set<string>> {
  const runs = await (await getDataSource()).getRepository(MoodleSyncRun).findBy({
    termId,
    mode,
    status: In(mode === 'MANUAL' ? [...OPEN_RUN_STATUSES] : ['QUEUED']),
  });
  return new Set(runs.flatMap((r) => r.linkIds ?? all));
}

export interface RequestSyncResult {
  runIds: string[];
  /** Số lớp sẽ đọc. */
  courses: number;
  /** Lớp bỏ qua vì đang đọc hoặc còn dữ liệu chờ xác nhận. */
  skipped: { sectionCode: string; reason: 'SYNC_RUNNING' | 'SYNC_PENDING' }[];
}

const SKIP_MESSAGES = {
  SYNC_RUNNING: 'Các lớp này đang được đồng bộ, chờ xong rồi thử lại.',
  SYNC_PENDING:
    'Lần đồng bộ trước còn dữ liệu chờ xác nhận, hãy Xác nhận nhập hoặc Hủy trước khi đồng bộ lại.',
} as const;

/**
 * Admin bấm "Đồng bộ" (mọi lớp đang bật hoặc các lớp được chọn): tối đa 2 lần đồng bộ — lớp Thủ công
 * (chờ xác nhận) và lớp Tự động (nhập luôn). Lớp Thủ công đang vướng bị bỏ qua, không chặn lớp khác.
 */
export async function requestMoodleSync(
  termId: string,
  actorId: string,
  enqueue: MoodleSyncEnqueuer = enqueueMoodleSync,
  linkIds?: readonly string[],
): Promise<RequestSyncResult> {
  const dataSource = await getDataSource();
  const term = await dataSource.getRepository(Term).findOneBy({ termId });
  if (!term) throw new AppError('TERM_NOT_FOUND', 'Không tìm thấy học kỳ.');
  if (term.closedAt)
    throw new AppError('TERM_CLOSED', `${term.termName} đã chốt, không nhận thêm dữ liệu.`);
  const links = await dataSource.getRepository(MoodleCourseLink).find({
    where: { termId, enabled: true, ...(linkIds ? { id: In([...linkIds]) } : {}) },
    order: { sectionCode: 'ASC' },
  });
  if (links.length === 0)
    throw new AppError('NO_LINKED_COURSE', 'Chưa có lớp học phần nào được đồng bộ ở học kỳ này.');
  const allIds = links.map((l) => l.id);
  const waiting = await sectionsAwaitingConfirm(termId);
  const skipped: RequestSyncResult['skipped'] = [];
  const result: RequestSyncResult = { runIds: [], courses: 0, skipped };
  for (const mode of ['MANUAL', 'AUTO'] as const) {
    const open = await linksInOpenRuns(termId, mode, allIds);
    const ready = links.filter((l) => {
      if (l.syncMode !== mode) return false;
      const reason = open.has(l.id)
        ? ('SYNC_RUNNING' as const)
        : mode === 'MANUAL' && waiting.has(l.sectionCode)
          ? ('SYNC_PENDING' as const)
          : null;
      if (reason) skipped.push({ sectionCode: l.sectionCode, reason });
      return !reason;
    });
    if (ready.length === 0) continue;
    result.runIds.push(
      await createSyncRun(
        { termId, mode, trigger: 'MANUAL', requestedBy: actorId, linkIds: ready.map((l) => l.id) },
        ready.length,
      ),
    );
    result.courses += ready.length;
  }
  const reason = skipped[0]?.reason;
  if (result.courses === 0 && reason) throw new AppError(reason, SKIP_MESSAGES[reason]);
  for (const runId of result.runIds) await enqueue(runId);
  return result;
}

// ── Chạy lần đồng bộ ────────────────────────────────────────────────────────────────────

export interface RunMoodleSyncDeps {
  client?: MoodleClient;
  enqueueImport?: ImportEnqueuer;
  now?: Date;
  resolver?: StudentResolver;
  /** Tiền tố tên file sinh ra (test dùng `tst-` để bộ dọn dẹp nhận ra). */
  fileNamePrefix?: string;
  /** Đặt job hạn nộp (chỉ khóa Tự động). */
  scheduleDue?: MoodleDueScheduler;
}
type CollectDeps = Required<
  Pick<RunMoodleSyncDeps, 'client' | 'now' | 'resolver' | 'fileNamePrefix'>
>;

/** Hạn nộp chung + hạn riêng (nhóm, cá nhân) của mọi bài (job hạn nộp, kiểm hạn còn đúng). */
export function activitiesOf(snapshot: CourseSnapshot): MoodleSeenActivity[] {
  return snapshot.modules.flatMap((m): MoodleSeenActivity[] => {
    if (m.type !== 'assign' && m.type !== 'quiz') return [];
    const dues = [...new Set([m.due, ...m.overrides.map((o) => o.due)].filter((t) => t > 0))].sort(
      (a, b) => a - b,
    );
    return [
      { kind: m.type === 'quiz' ? 'QUIZ' : 'ASSIGNMENT', id: m.instance, name: m.name, dues },
    ];
  });
}

interface CollectedCourse {
  stat: MoodleSyncCourseStats;
  dueJobs: MoodleDueJob[];
  files: ImportFileInput[];
  tables: DatasetTables | null;
  /** Lỗi vì Moodle không trả lời (khác lỗi riêng của lớp). */
  unreachable: boolean;
}

const datasetRows = (d: MoodleDataset) =>
  DATASET_FILE_KEYS.reduce((n, key) => n + d.tables[key].length, 0);

const emptyStat = (link: MoodleCourseLink): MoodleSyncCourseStats => ({
  linkId: link.id,
  sectionCode: link.sectionCode,
  courseId: link.courseId,
  rows: 0,
  students: 0,
  sessions: 0,
  activities: 0,
  unknownStudents: 0,
  notes: [],
  unchanged: false,
  error: null,
  changes: null,
});

/** Kéo đủ 1 lớp → 14 file bộ dữ liệu chuẩn + cập nhật liên kết (dấu vân tay, rời khóa / bài đã xóa). */
async function collectCourse(link: MoodleCourseLink, deps: CollectDeps): Promise<CollectedCourse> {
  const repo = (await getDataSource()).getRepository(MoodleCourseLink);
  const stat = emptyStat(link);
  const startedAt = new Date();
  try {
    const snapshot = await fetchCourseSnapshot(deps.client, link.moodleCourseId);
    const events = await fetchCourseLogs(deps.client, link.moodleCourseId);
    const dataset = buildMoodleDataset({
      snapshot,
      events,
      sectionCode: link.sectionCode,
      courseId: link.courseId,
      courseName: link.courseName,
      termCode: link.termId,
      resolve: deps.resolver,
      syncedAt: deps.now,
    });
    const activities = activitiesOf(snapshot);
    Object.assign(stat, {
      rows: datasetRows(dataset),
      students: dataset.studentIds.length,
      sessions: dataset.tables['buoi-hoc'].length,
      activities: dataset.tables.bai.length,
      unknownStudents: dataset.unknownStudents.length,
      notes: dataset.notes.slice(0, 20),
    });
    await repo.update(
      { id: link.id },
      {
        lastSyncAt: deps.now,
        lastCheckedAt: deps.now,
        lastError: null,
        moodleChangedAt: null,
        fingerprint: courseFingerprint(snapshot, dataset.studentIds),
        // Đã kéo đủ → sự kiện đến TRƯỚC lần kéo này đã được xử lý.
        ...(link.pendingEventAt && link.pendingEventAt <= startedAt
          ? { pendingEventAt: null }
          : {}),
        unknownStudents: dataset.unknownStudents.slice(0, 500),
        ...nextDepartures(link, dataset.studentIds, activities, deps.now),
      },
    );
    return {
      stat,
      unreachable: false,
      tables: dataset.tables,
      dueJobs: activities.flatMap((a) =>
        (a.dues ?? []).map((dueAt) => ({ linkId: link.id, kind: a.kind, activityId: a.id, dueAt })),
      ),
      files: DATASET_FILE_KEYS.map((key) => ({
        fileName: `${deps.fileNamePrefix}${link.sectionCode}_${key}.csv`,
        data: Buffer.from(toCsv(key, dataset.tables[key]), 'utf8'),
      })),
    };
  } catch (error) {
    stat.error = describeMoodleError(error);
    logger.warn({ linkId: link.id, err: stat.error }, 'đồng bộ Moodle: lỗi đọc khóa học');
    await repo.update({ id: link.id }, { lastSyncAt: deps.now, lastError: stat.error });
    return { stat, dueJobs: [], files: [], tables: null, unreachable: isMoodleUnreachable(error) };
  }
}

async function linksOf(run: MoodleSyncRun): Promise<MoodleCourseLink[]> {
  return (await getDataSource()).getRepository(MoodleCourseLink).find({
    where: {
      termId: run.termId,
      enabled: true,
      syncMode: run.mode,
      ...(run.linkIds ? { id: In(run.linkIds) } : {}),
    },
    order: { sectionCode: 'ASC' },
  });
}

/** Tiến độ + kết quả của 1 lần đồng bộ, ghi xuống DB sau mỗi lớp. */
class RunProgress {
  readonly courses: MoodleSyncCourseStats[];
  readonly batchIds: Record<string, string>;

  constructor(
    private readonly run: MoodleSyncRun,
    private readonly total: number,
  ) {
    // Job chạy lại sau khi worker dừng: giữ các lớp đã đọc xong, đọc tiếp lớp còn lại.
    this.courses = (run.stats?.courses ?? []).filter((c) => !c.error);
    this.batchIds = { ...run.batchIds };
  }

  has(linkId: string): boolean {
    return this.courses.some((c) => c.linkId === linkId);
  }

  add(stat: MoodleSyncCourseStats): void {
    this.courses.push({ ...stat, readAt: new Date().toISOString() });
  }

  async save(extra: Partial<MoodleSyncRun> = {}): Promise<void> {
    await (await getDataSource()).getRepository(MoodleSyncRun).update(
      { id: this.run.id },
      {
        batchIds: this.batchIds,
        stats: { courses: this.courses, total: this.total },
        heartbeatAt: new Date(),
        ...extra,
      },
    );
  }
}

/** Lớp có dữ liệu đổi → 1 đợt nhập (đủ 14 file: file sau tham chiếu file trước) vào hàng đợi ngay. */
async function stageCourse(
  run: MoodleSyncRun,
  course: CollectedCourse,
  progress: RunProgress,
  enqueueImport: ImportEnqueuer,
): Promise<void> {
  const { stat, files, tables } = course;
  if (!tables) {
    progress.add(stat);
    return progress.save();
  }
  const latest = await findLatestFileChecksums(
    files.map((f) => f.fileName),
    DATA_TYPE,
    run.termId,
  );
  if (files.every((f) => latest.get(f.fileName) === fileChecksum(f.data))) {
    stat.unchanged = true;
    progress.add(stat);
    return progress.save();
  }
  stat.changes = await computeMoodleChanges(run.termId, stat.sectionCode, tables);
  const { batchId } = await createImportBatch(
    {
      dataType: DATA_TYPE,
      termId: run.termId,
      courseId: null,
      parentBatchId: null,
      source: ImportSource.MOODLE,
      files,
    },
    run.requestedBy,
    // Ghi `batchIds` TRƯỚC khi vào hàng đợi: bước tự xác nhận (sau kiểm tra) tra lần đồng bộ theo id
    // đợt nhập — kiểm tra chạy nhanh hơn thì không thấy (Phase 10c).
    async (step, id) => {
      progress.batchIds[stat.sectionCode] = id;
      progress.add(stat);
      await progress.save();
      await enqueueImport(step, id);
    },
  );
  // Mỗi đợt là ảnh chụp đủ của lớp → đợt cũ còn chờ Admin đã được đợt này thay.
  if (run.mode === 'AUTO') {
    await discardWaitingBatches(run.termId, [stat.sectionCode], MOODLE_SYSTEM_USER_ID, {
      except: batchId,
    });
  }
}

const NOT_READ = 'Chưa đọc: mất kết nối Moodle. Hệ thống tự đọc bù khi có lại kết nối.';

/** Đánh dấu các lớp chưa đọc được để lịch dò đọc bù ngay khi Moodle hoạt động lại. */
async function markForRetry(links: readonly MoodleCourseLink[]): Promise<void> {
  if (links.length === 0) return;
  await (
    await getDataSource()
  )
    .getRepository(MoodleCourseLink)
    .update({ id: In(links.map((l) => l.id)), syncMode: 'AUTO' }, { pendingEventAt: new Date() });
}

async function readCourses(
  run: MoodleSyncRun,
  links: MoodleCourseLink[],
  progress: RunProgress,
  deps: CollectDeps & Pick<RunMoodleSyncDeps, 'enqueueImport' | 'scheduleDue'>,
): Promise<{ unreachable: boolean }> {
  let failures = 0;
  const missed: MoodleCourseLink[] = [];
  for (const link of links) {
    if (progress.has(link.id)) continue;
    if (failures >= MAX_UNREACHABLE_COURSES) {
      missed.push(link);
      progress.add({ ...emptyStat(link), error: NOT_READ, skipped: true });
      continue;
    }
    const course = await collectCourse(link, deps);
    failures = course.unreachable ? failures + 1 : 0;
    if (course.unreachable) missed.push(link);
    try {
      await stageCourse(run, course, progress, deps.enqueueImport ?? enqueueImportJob);
    } catch (error) {
      // Lỗi khi tạo đợt nhập của lớp này không được làm dừng các lớp sau.
      logger.error({ linkId: link.id, err: String(error) }, 'đồng bộ Moodle: lỗi tạo đợt nhập');
      if (!progress.has(link.id))
        progress.add({ ...course.stat, error: 'Không tạo được đợt nhập.' });
      await progress.save();
    }
    if (run.mode === 'AUTO') {
      await (deps.scheduleDue ?? scheduleMoodleDueJobs)(course.dueJobs, deps.now);
    }
  }
  const unreachable = failures >= MAX_UNREACHABLE_COURSES;
  if (unreachable) await recordMoodleDown('Moodle không trả lời khi đang đọc dữ liệu.');
  await markForRetry(missed);
  return { unreachable };
}

async function finishRun(run: MoodleSyncRun, progress: RunProgress): Promise<void> {
  const { courses, batchIds } = progress;
  const failed = courses.filter((c) => c.error).length;
  const allFailed = courses.length > 0 && failed === courses.length;
  const status = Object.keys(batchIds).length > 0 ? 'STAGED' : allFailed ? 'FAILED' : 'NO_CHANGE';
  await progress.save({
    status,
    errorMessage: failed > 0 ? `Không đọc được ${failed}/${courses.length} lớp học phần.` : null,
    finishedAt: new Date(),
  });
  if (run.mode === 'AUTO' && status === 'STAGED') {
    await writeAuditLog({
      actorId: MOODLE_SYSTEM_USER_ID,
      action: 'MOODLE_SYNC_AUTO',
      targetType: 'MoodleSyncRun',
      targetId: run.id,
      detail: { termId: run.termId, trigger: run.trigger, batchIds, courses: courses.length },
    });
  }
}

/**
 * Job `moodle-sync`: chạy 1 lần đồng bộ (`QUEUED` / `RUNNING` dở dang). Gọi thử Moodle trước: không trả
 * lời → `FAILED` ngay, không thử từng lớp. Lớp Tự động: đặt job hạn nộp cho các hạn còn ở tương lai.
 */
export async function runMoodleSync(
  runId: string,
  deps: RunMoodleSyncDeps = {},
): Promise<MoodleSyncRun> {
  const runs = (await getDataSource()).getRepository(MoodleSyncRun);
  const run = await runs.findOneByOrFail({ id: runId });
  if (!OPEN_RUN_STATUSES.includes(run.status)) return run;
  await runs.update({ id: runId }, { status: 'RUNNING', heartbeatAt: new Date() });
  try {
    const client = deps.client ?? getMoodleClientFromEnv();
    const links = await linksOf(run);
    const progress = new RunProgress(run, links.length);
    if (!(await probeMoodle(client))) {
      await markForRetry(links);
      const left = links.filter((l) => !progress.has(l.id));
      for (const l of left) progress.add({ ...emptyStat(l), error: NOT_READ, skipped: true });
      await finishRun(run, progress);
      return await runs.findOneByOrFail({ id: runId });
    }
    const { unreachable } = await readCourses(run, links, progress, {
      ...deps,
      client,
      now: deps.now ?? new Date(),
      resolver: deps.resolver ?? (await buildStudentResolver()),
      fileNamePrefix: deps.fileNamePrefix ?? '',
    });
    await finishRun(run, progress);
    // Mất kết nối đã có chuông riêng; lỗi của từng lớp thì báo ở đây.
    if (!unreachable && progress.courses.some((c) => c.error)) await notifyMoodleReview(run.termId);
  } catch (error) {
    await failMoodleSync(runId, describeMoodleError(error));
    throw error;
  }
  return runs.findOneByOrFail({ id: runId });
}

/** Hết số lần thử của job / lỗi giữa chừng → đánh dấu lỗi; lớp đã có đợt nhập vẫn giữ. */
export async function failMoodleSync(runId: string, reason: string | undefined): Promise<void> {
  await (
    await getDataSource()
  ).query(
    `UPDATE moodle_sync_runs
     SET status = CASE WHEN batch_ids <> '{}'::jsonb THEN 'STAGED' ELSE 'FAILED' END,
         error_message = $2, finished_at = now()
     WHERE id = $1 AND status = ANY($3::text[])`,
    [runId, reason?.slice(0, 500) ?? 'Lỗi không rõ', OPEN_RUN_STATUSES],
  );
}

/** Không có nhịp nào quá thời gian này = lần đồng bộ bị gián đoạn (worker dừng giữa chừng). */
export const INTERRUPTED_RUN_MINUTES = 15;

/**
 * Lần đồng bộ treo `QUEUED`/`RUNNING` không có nhịp > 15 phút → kết thúc (đã có đợt nhập → `STAGED`, chưa
 * có → `FAILED`). Dữ liệu không mất: dấu vân tay của lớp chưa cập nhật nên lần dò sau tự kéo lại. Gọi ở
 * lịch dò thay đổi.
 */
export async function failInterruptedMoodleRuns(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - INTERRUPTED_RUN_MINUTES * 60_000);
  const rows = await (
    await getDataSource()
  ).query<[unknown[], number]>(
    `UPDATE moodle_sync_runs
     SET status = CASE WHEN batch_ids <> '{}'::jsonb THEN 'STAGED' ELSE 'FAILED' END,
         error_message = 'Bị gián đoạn, lần dò thay đổi sau sẽ đọc lại.', finished_at = $2
     WHERE status = ANY($3::text[]) AND COALESCE(heartbeat_at, created_at) < $1
     RETURNING id`,
    [cutoff, now, OPEN_RUN_STATUSES],
  );
  return rows[1];
}
