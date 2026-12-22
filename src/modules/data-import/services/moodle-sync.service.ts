/**
 * Đồng bộ Moodle (Phase 18 — docs/rules/12, docs/tich-hop-moodle.md 2b, 4). 1 lần đồng bộ: đọc
 * các khóa ĐÃ BẬT cùng chế độ của 1 học kỳ → bộ dữ liệu chuẩn 14 bảng (hàm thuần, chung lõi với lệnh
 * ghép 4 file) → mỗi khóa 1 đợt nhập `COURSE_DATASET` nguồn `MOODLE` đi qua ĐÚNG đường nạp 2 bước →
 * `STAGED`. Chạy tay: Admin xác nhận; Tự động: tự xác nhận khi lỗi ≤ 10% (`moodle-auto.service`). Khóa
 * không đổi so với đợt nhập gần nhất bị bỏ qua; sinh viên Moodle chưa có trong EWARS bỏ qua + đếm riêng.
 */
import { type EntityManager, In, LessThan, MoreThanOrEqual, Not } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { MoodleCourseLink, type MoodleSeenActivity } from '@/db/entities/moodle-course-link.entity';
import {
  type MoodleSyncBatchIds,
  type MoodleSyncCourseStats,
  MoodleSyncRun,
} from '@/db/entities/moodle-sync-run.entity';
import { Student } from '@/db/entities/student.entity';
import { Term } from '@/db/entities/term.entity';
import { User } from '@/db/entities/user.entity';
import {
  ImportBatchStatus,
  ImportSource,
  type MoodleSyncMode,
  type MoodleSyncTrigger,
  UserAccountStatus,
  UserRole,
} from '@/db/enums';
import { writeAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import {
  MOODLE_SYSTEM_USER_EMAIL,
  MOODLE_SYSTEM_USER_ID,
  MOODLE_SYSTEM_USER_NAME,
} from '@/lib/system-accounts';
import { type MoodleClient } from '../moodle/client';
import { nextDepartures } from '../moodle/departures';
import { buildMoodleDataset, type MoodleDataset, type StudentResolver } from '../moodle/dataset';
import { courseFingerprint, fetchCourseLogs, fetchCourseSnapshot } from '../moodle/fetch-course';
import { type CourseSnapshot } from '../moodle/schemas';
import { DATASET_FILE_KEYS, toCsv } from '../teacher-files/dataset-files';
import { listBatchStatusMaps } from './attendance-status-map.service';
import { readSummary } from './import-summary';
import {
  confirmImportBatch,
  createImportBatch,
  discardImportBatch,
  fileChecksum,
  findLatestFileChecksums,
  type ImportFileInput,
} from './import-batch.service';
import { enqueueImportJob, type ImportEnqueuer } from './import-queue';
import { describeMoodleError, getMoodleClientFromEnv } from './moodle-link.service';
import {
  enqueueMoodleSync,
  type MoodleDueJob,
  type MoodleDueScheduler,
  MOODLE_JOB,
  type MoodleSyncEnqueuer,
  scheduleMoodleDueJobs,
} from './moodle-queue';

export const MOODLE_SYNC_JOB = MOODLE_JOB.run;
export { enqueueMoodleSync, type MoodleSyncEnqueuer };

const DATA_TYPE = 'COURSE_DATASET';

const OPEN_RUN_STATUSES = ['QUEUED', 'RUNNING'] as const;
const LOADED_STATUSES: readonly ImportBatchStatus[] = [
  ImportBatchStatus.LOADED,
  ImportBatchStatus.RECONCILED,
];

const batchIdList = (ids: MoodleSyncBatchIds): string[] => Object.values(ids).filter(Boolean);

const isPendingBatch = (b: Pick<ImportBatch, 'status' | 'summary'>) =>
  b.status === ImportBatchStatus.VALIDATING ||
  (b.status === ImportBatchStatus.STAGED && !readSummary(b.summary).confirmedAt);

let systemUserReady = false;
/** Tài khoản hệ thống `SYSTEM_MOODLE` (không đăng nhập được) — tạo nếu chưa có. */
export async function ensureMoodleSystemUser(): Promise<string> {
  const dataSource = await getDataSource();
  if (systemUserReady) {
    const exists = await dataSource.getRepository(User).existsBy({ userId: MOODLE_SYSTEM_USER_ID });
    if (exists) return MOODLE_SYSTEM_USER_ID;
  }
  await dataSource
    .createQueryBuilder()
    .insert()
    .into(User)
    .values({
      userId: MOODLE_SYSTEM_USER_ID,
      fullName: MOODLE_SYSTEM_USER_NAME,
      email: MOODLE_SYSTEM_USER_EMAIL,
      role: UserRole.ADMIN,
      accountStatus: UserAccountStatus.SUSPENDED,
      authUserId: null,
    })
    .orIgnore()
    .execute();
  systemUserReady = true;
  return MOODLE_SYSTEM_USER_ID;
}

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

async function batchesOf(runs: MoodleSyncRun[]): Promise<Map<string, ImportBatch>> {
  const ids = runs.flatMap((r) => batchIdList(r.batchIds));
  if (ids.length === 0) return new Map();
  const batches = await (await getDataSource()).getRepository(ImportBatch).find({
    select: { id: true, status: true, summary: true },
    where: { id: In(ids) },
  });
  return new Map(batches.map((b) => [b.id, b]));
}

const runLinkIds = (run: MoodleSyncRun) => (run.stats?.courses ?? []).map((c) => c.linkId);

/**
 * Lần đồng bộ Chạy tay còn lô chờ xác nhận — chặn đồng bộ mới chồng lên. `linkId`: chỉ tính lần có
 * khóa này (đổi khóa sang Tự động).
 */
export async function hasPendingRun(termId: string, linkId?: string): Promise<boolean> {
  const runs = await (await getDataSource()).getRepository(MoodleSyncRun).find({
    where: { termId, status: 'STAGED', mode: 'MANUAL' },
    order: { createdAt: 'DESC' },
    take: 10,
  });
  const relevant = linkId ? runs.filter((r) => runLinkIds(r).includes(linkId)) : runs;
  const batches = await batchesOf(relevant);
  return relevant.some((r) =>
    batchIdList(r.batchIds).some((id) => {
      const b = batches.get(id);
      return b ? isPendingBatch(b) : false;
    }),
  );
}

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
        stats: null,
        errorMessage: null,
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

/**
 * Admin bấm "Đồng bộ ngay": tối đa 2 lần đồng bộ — khóa Chạy tay (lô chờ xác nhận) và khóa Tự động
 * (nạp luôn). Chặn khi lần Chạy tay trước còn chạy / còn lô chờ.
 */
export async function requestMoodleSync(
  termId: string,
  actorId: string,
  enqueue: MoodleSyncEnqueuer = enqueueMoodleSync,
): Promise<{ runIds: string[] }> {
  const dataSource = await getDataSource();
  const term = await dataSource.getRepository(Term).findOneBy({ termId });
  if (!term) throw new AppError('TERM_NOT_FOUND', 'Không tìm thấy học kỳ.');
  if (term.closedAt)
    throw new AppError('TERM_CLOSED', `${term.termName} đã chốt, không nhận thêm dữ liệu.`);
  const links = await dataSource.getRepository(MoodleCourseLink).findBy({ termId, enabled: true });
  if (links.length === 0)
    throw new AppError('NO_LINKED_COURSE', 'Chưa bật khóa học Moodle nào cho học kỳ này.');
  const count = (mode: MoodleSyncMode) => links.filter((l) => l.syncMode === mode).length;
  const runs = dataSource.getRepository(MoodleSyncRun);
  const created: string[] = [];
  if (count('MANUAL') > 0) {
    if (await runs.existsBy({ termId, mode: 'MANUAL', status: In([...OPEN_RUN_STATUSES]) })) {
      throw new AppError('SYNC_RUNNING', 'Đang có lần đồng bộ chạy cho học kỳ này, chờ xong.');
    }
    if (await hasPendingRun(termId)) {
      throw new AppError(
        'SYNC_PENDING',
        'Lần đồng bộ trước còn dữ liệu chờ xác nhận, hãy Xác nhận nhập hoặc Hủy trước.',
      );
    }
    const input = { termId, mode: 'MANUAL', trigger: 'MANUAL', requestedBy: actorId } as const;
    created.push(await createSyncRun({ ...input, linkIds: null }, count('MANUAL')));
  }
  // Khóa Tự động: lần đang chờ chạy đã bao gồm mọi khóa → không tạo thêm.
  if (count('AUTO') > 0 && !(await runs.existsBy({ termId, mode: 'AUTO', status: 'QUEUED' }))) {
    const input = { termId, mode: 'AUTO', trigger: 'MANUAL', requestedBy: actorId } as const;
    created.push(await createSyncRun({ ...input, linkIds: null }, count('AUTO')));
  }
  for (const runId of created) await enqueue(runId);
  return { runIds: created };
}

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
}

const datasetRows = (d: MoodleDataset) =>
  DATASET_FILE_KEYS.reduce((n, key) => n + d.tables[key].length, 0);

/** Kéo đủ 1 khóa → 14 file bộ dữ liệu chuẩn + cập nhật liên kết (dấu vân tay, rời khóa / bài đã xóa). */
async function collectCourse(link: MoodleCourseLink, deps: CollectDeps): Promise<CollectedCourse> {
  const repo = (await getDataSource()).getRepository(MoodleCourseLink);
  const stat: MoodleSyncCourseStats = {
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
  };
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
    return { stat, dueJobs: [], files: [] };
  }
}

/** Mỗi khóa có dữ liệu đổi → 1 đợt nhập (đủ 14 file: file sau tham chiếu file trước). */
async function stageCourses(
  run: MoodleSyncRun,
  collected: CollectedCourse[],
  enqueueImport: ImportEnqueuer,
): Promise<MoodleSyncBatchIds> {
  const batchIds: MoodleSyncBatchIds = {};
  for (const { stat, files } of collected) {
    if (files.length === 0) continue;
    const latest = await findLatestFileChecksums(
      files.map((f) => f.fileName),
      DATA_TYPE,
      run.termId,
    );
    if (files.every((f) => latest.get(f.fileName) === fileChecksum(f.data))) {
      stat.unchanged = true;
      continue;
    }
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
      enqueueImport,
    );
    batchIds[stat.sectionCode] = batchId;
  }
  return batchIds;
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

/**
 * Job `moodle-sync`: chạy 1 lần đồng bộ. Idempotent theo trạng thái (chỉ chạy lần `QUEUED`/`RUNNING`
 * chưa tạo lô). Khóa Tự động: đặt job hạn nộp cho các hạn còn ở tương lai.
 */
export async function runMoodleSync(
  runId: string,
  deps: RunMoodleSyncDeps = {},
): Promise<MoodleSyncRun> {
  const runs = (await getDataSource()).getRepository(MoodleSyncRun);
  const run = await runs.findOneByOrFail({ id: runId });
  if (!(OPEN_RUN_STATUSES as readonly string[]).includes(run.status)) return run;
  await runs.update({ id: runId }, { status: 'RUNNING' });
  const now = deps.now ?? new Date();
  try {
    const collectDeps: CollectDeps = {
      client: deps.client ?? getMoodleClientFromEnv(),
      now,
      resolver: deps.resolver ?? (await buildStudentResolver()),
      fileNamePrefix: deps.fileNamePrefix ?? '',
    };
    const collected: CollectedCourse[] = [];
    for (const link of await linksOf(run)) collected.push(await collectCourse(link, collectDeps));
    const courses = collected.map((c) => c.stat);
    // Hoãn đưa lô vào hàng đợi kiểm tra tới khi lần đồng bộ đã ghi `batchIds`: bước tự xác nhận
    // (sau kiểm tra) tra lần đồng bộ theo id lô — kiểm tra chạy nhanh hơn thì không thấy (Phase 10c).
    const deferred: Parameters<ImportEnqueuer>[] = [];
    const batchIds = await stageCourses(run, collected, (step, batchId) => {
      deferred.push([step, batchId]);
      return Promise.resolve();
    });
    if (run.mode === 'AUTO') {
      await (deps.scheduleDue ?? scheduleMoodleDueJobs)(
        collected.flatMap((c) => c.dueJobs),
        now,
      );
    }
    const allFailed = courses.length > 0 && courses.every((c) => c.error);
    const status = Object.keys(batchIds).length > 0 ? 'STAGED' : allFailed ? 'FAILED' : 'NO_CHANGE';
    await runs.update(
      { id: runId },
      {
        status,
        batchIds,
        stats: { courses },
        errorMessage: allFailed ? 'Không đọc được khóa học nào từ Moodle.' : null,
        finishedAt: new Date(),
      },
    );
    const enqueueImport = deps.enqueueImport ?? enqueueImportJob;
    for (const [step, batchId] of deferred) await enqueueImport(step, batchId);
    if (run.mode === 'AUTO' && status === 'STAGED') {
      await writeAuditLog({
        actorId: MOODLE_SYSTEM_USER_ID,
        action: 'MOODLE_SYNC_AUTO',
        targetType: 'MoodleSyncRun',
        targetId: runId,
        detail: { termId: run.termId, trigger: run.trigger, batchIds, courses: courses.length },
      });
    }
  } catch (error) {
    await runs.update(
      { id: runId },
      { status: 'FAILED', errorMessage: describeMoodleError(error), finishedAt: new Date() },
    );
    throw error;
  }
  return runs.findOneByOrFail({ id: runId });
}

/** Hết số lần thử của job → đánh dấu lỗi để trang không hiện "đang đồng bộ" mãi. */
export async function failMoodleSync(runId: string, reason: string | undefined): Promise<void> {
  await (await getDataSource()).getRepository(MoodleSyncRun).update(
    { id: runId, status: In([...OPEN_RUN_STATUSES]) },
    {
      status: 'FAILED',
      errorMessage: reason?.slice(0, 500) ?? 'Lỗi không rõ',
      finishedAt: new Date(),
    },
  );
}

/** 1 lần đồng bộ không chạy quá thời gian này — quá là bị gián đoạn (worker dừng giữa chừng). */
export const INTERRUPTED_RUN_MINUTES = 15;

/**
 * Lần đồng bộ treo `QUEUED`/`RUNNING` quá 15 phút (worker bị tắt khi đang chạy job gom / dò / hạn nộp
 * — job chạy lại không tạo lại đúng lần đó) → `FAILED`. Dữ liệu không mất: dấu vân tay của khóa chưa
 * cập nhật nên lần dò sau tự kéo lại. Gọi ở lịch dò thay đổi.
 */
export async function failInterruptedMoodleRuns(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - INTERRUPTED_RUN_MINUTES * 60_000);
  const result = await (await getDataSource()).getRepository(MoodleSyncRun).update(
    { status: In([...OPEN_RUN_STATUSES]), createdAt: LessThan(cutoff) },
    {
      status: 'FAILED',
      errorMessage: 'Bị gián đoạn, lần dò thay đổi sau sẽ kéo lại.',
      finishedAt: now,
    },
  );
  return result.affected ?? 0;
}

async function runBatches(runId: string): Promise<{ run: MoodleSyncRun; batches: ImportBatch[] }> {
  const dataSource = await getDataSource();
  const run = await dataSource.getRepository(MoodleSyncRun).findOneBy({ id: runId });
  if (!run) throw new AppError('SYNC_NOT_FOUND', 'Không tìm thấy lần đồng bộ.');
  const ids = batchIdList(run.batchIds);
  const batches = ids.length
    ? await dataSource.getRepository(ImportBatch).find({ where: { id: In(ids) } })
    : [];
  return { run, batches };
}

/**
 * Đã có lần đồng bộ MỚI HƠN cùng học kỳ, chung khóa, có lô đã xác nhận / đã nạp → dữ liệu chờ của
 * lần này đã cũ (xác nhận sẽ ghi đè dữ liệu mới bằng dữ liệu cũ — Phase 10c).
 */
export async function isSyncRunStale(run: MoodleSyncRun): Promise<boolean> {
  const mine = new Set(runLinkIds(run));
  const later = (
    await (await getDataSource()).getRepository(MoodleSyncRun).find({
      // Loại chính nó: `createdAt` của JS chỉ tới mili-giây, cột timestamptz tới micro-giây → chính lần
      // này cũng "lớn hơn" mốc của nó.
      where: {
        id: Not(run.id),
        termId: run.termId,
        status: 'STAGED',
        createdAt: MoreThanOrEqual(run.createdAt),
      },
    })
  ).filter((r) => runLinkIds(r).some((id) => mine.has(id)));
  const batches = await batchesOf(later);
  return later.some((r) =>
    batchIdList(r.batchIds).some((id) => {
      const b = batches.get(id);
      return b
        ? LOADED_STATUSES.includes(b.status) || Boolean(readSummary(b.summary).confirmedAt)
        : false;
    }),
  );
}

const sectionOfBatch = (run: MoodleSyncRun, batchId: string) =>
  Object.entries(run.batchIds).find(([, id]) => id === batchId)?.[0] ?? batchId;

/** Xác nhận nạp mọi đợt nhập của lần đồng bộ (đã xác nhận ký hiệu điểm danh của từng lớp học phần). */
export async function confirmMoodleSync(
  runId: string,
  actorId: string,
  enqueue: ImportEnqueuer = enqueueImportJob,
): Promise<{ confirmed: number }> {
  const { run, batches } = await runBatches(runId);
  if (run.status !== 'STAGED')
    throw new AppError('INVALID_STATUS', 'Lần đồng bộ không có dữ liệu chờ xác nhận.');
  if (
    batches.some(
      (b) => b.status === ImportBatchStatus.UPLOADING || b.status === ImportBatchStatus.VALIDATING,
    )
  ) {
    throw new AppError('SYNC_VALIDATING', 'Dữ liệu đang được kiểm tra, chờ vài giây rồi xác nhận.');
  }
  const pending = batches.filter(
    (b) => b.status === ImportBatchStatus.STAGED && !readSummary(b.summary).confirmedAt,
  );
  if (pending.length === 0)
    throw new AppError('INVALID_STATUS', 'Không còn đợt nhập nào chờ xác nhận.');
  if (await isSyncRunStale(run)) {
    throw new AppError(
      'SYNC_STALE',
      'Đã có lần đồng bộ mới hơn được nhập cho khóa học này, dữ liệu đang chờ đã cũ. Hãy Hủy rồi Đồng bộ lại.',
    );
  }
  const needMap: string[] = [];
  for (const batch of pending) {
    if ((await listBatchStatusMaps(batch)).some((m) => !m.confirmedMark)) {
      needMap.push(sectionOfBatch(run, batch.id));
    }
  }
  if (needMap.length > 0) {
    throw new AppError(
      'STATUS_MAP_UNCONFIRMED',
      `Chưa xác nhận ký hiệu điểm danh của ${needMap.join(', ')}. Mở đợt nhập của lớp học phần đó, xác nhận ký hiệu rồi quay lại.`,
    );
  }
  for (const batch of pending) await confirmImportBatch(batch.id, actorId, enqueue);
  await writeAuditLog({
    actorId,
    action: 'MOODLE_SYNC_CONFIRMED',
    targetType: 'MoodleSyncRun',
    targetId: runId,
    detail: { batchIds: pending.map((b) => b.id) },
  });
  return { confirmed: pending.length };
}

/** "Hủy": hủy mọi lô chưa xác nhận của lần đồng bộ. */
export async function discardMoodleSync(
  runId: string,
  actorId: string,
): Promise<{ discarded: number }> {
  const { batches } = await runBatches(runId);
  const pending = batches.filter(
    (b) => b.status === ImportBatchStatus.STAGED && !readSummary(b.summary).confirmedAt,
  );
  if (pending.length === 0) throw new AppError('INVALID_STATUS', 'Không còn đợt nhập nào để hủy.');
  for (const batch of pending) await discardImportBatch(batch.id, actorId);
  await writeAuditLog({
    actorId,
    action: 'MOODLE_SYNC_DISCARDED',
    targetType: 'MoodleSyncRun',
    targetId: runId,
    detail: { batchIds: pending.map((b) => b.id) },
  });
  return { discarded: pending.length };
}

export interface MoodleSyncBatchDto {
  sectionCode: string;
  batchId: string;
  status: ImportBatchStatus;
  /** Còn ký hiệu điểm danh chưa xác nhận → phải mở đợt nhập để xác nhận trước. */
  needsStatusMap: boolean;
  totalRows: number;
  successRows: number;
  errorRows: number;
  confirmed: boolean;
}

export interface MoodleSyncRunDto {
  id: string;
  status: MoodleSyncRun['status'];
  trigger: MoodleSyncTrigger;
  mode: MoodleSyncMode;
  createdAt: string;
  finishedAt: string | null;
  errorMessage: string | null;
  courses: MoodleSyncCourseStats[];
  batches: MoodleSyncBatchDto[];
  canConfirm: boolean;
  canDiscard: boolean;
  /** Tự động nhưng lô nhiều lỗi (> 10%) hoặc có ký hiệu điểm danh lạ → chờ Admin. */
  needsReview: boolean;
  /** Còn lô đang tải lên / kiểm tra → trang tự làm mới. */
  busy: boolean;
}

async function toBatchDto(batch: ImportBatch, sectionCode: string): Promise<MoodleSyncBatchDto> {
  const confirmed = Boolean(readSummary(batch.summary).confirmedAt);
  const maps =
    batch.status === ImportBatchStatus.STAGED && !confirmed ? await listBatchStatusMaps(batch) : [];
  return {
    sectionCode,
    batchId: batch.id,
    status: batch.status,
    needsStatusMap: maps.some((m) => !m.confirmedMark),
    totalRows: batch.totalRows,
    successRows: batch.successRows,
    errorRows: batch.errorRows,
    confirmed,
  };
}

function toRunDto(run: MoodleSyncRun, list: MoodleSyncBatchDto[]): MoodleSyncRunDto {
  const loading = (b: MoodleSyncBatchDto) =>
    b.status === ImportBatchStatus.UPLOADING || b.status === ImportBatchStatus.VALIDATING;
  const validating = list.some(loading);
  const pending = list.filter((b) => b.status === ImportBatchStatus.STAGED && !b.confirmed);
  const canConfirm = run.status === 'STAGED' && pending.length > 0 && !validating;
  return {
    id: run.id,
    status: run.status,
    trigger: run.trigger,
    mode: run.mode,
    createdAt: run.createdAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString() ?? null,
    errorMessage: run.errorMessage,
    courses: run.stats?.courses ?? [],
    batches: list,
    canConfirm,
    canDiscard: run.status === 'STAGED' && pending.length > 0,
    needsReview: run.mode === 'AUTO' && canConfirm,
    busy:
      (OPEN_RUN_STATUSES as readonly string[]).includes(run.status) ||
      validating ||
      list.some((b) => b.confirmed && b.status === ImportBatchStatus.STAGED),
  };
}

/** Các lần đồng bộ gần nhất của học kỳ (mới nhất trước) — DTO thuần cho Client Component. */
export async function listMoodleSyncRuns(termId: string, limit = 5): Promise<MoodleSyncRunDto[]> {
  const dataSource = await getDataSource();
  const runs = await dataSource.getRepository(MoodleSyncRun).find({
    where: { termId },
    order: { createdAt: 'DESC' },
    take: limit,
  });
  const ids = runs.flatMap((r) => batchIdList(r.batchIds));
  const batches = ids.length
    ? await dataSource.getRepository(ImportBatch).find({ where: { id: In(ids) } })
    : [];
  const byId = new Map(batches.map((b) => [b.id, b]));
  return Promise.all(
    runs.map(async (run) => {
      const list = await Promise.all(
        Object.entries(run.batchIds).flatMap(([sectionCode, id]) => {
          const batch = byId.get(id);
          return batch ? [toBatchDto(batch, sectionCode)] : [];
        }),
      );
      return toRunDto(run, list);
    }),
  );
}
