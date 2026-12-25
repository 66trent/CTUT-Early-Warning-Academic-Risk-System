/**
 * Chế độ Tự động của đồng bộ Moodle (Phase 10c, sửa Phase 18b — docs/rules/12, docs/tich-hop-moodle.md
 * 4a–4c): sự kiện → gom 30 giây → kéo các khóa có sự kiện; lịch 10 phút nhận lớp mới + dò dấu vân tay;
 * mỗi đêm kéo đủ; job hạn nộp. Mọi lần (kể cả lần đầu) đi qua 1 cổng: lỗi ≤ 10% và ký hiệu điểm danh đã
 * rõ → tự xác nhận, nạp xong tự đánh giá (kể cả DEMO_MODE). Người thực hiện: `SYSTEM_MOODLE`.
 */
import { In, IsNull, LessThanOrEqual, MoreThan, Not } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { AttendanceStatusMap } from '@/db/entities/attendance-status-map.entity';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { MoodleCourseLink } from '@/db/entities/moodle-course-link.entity';
import { MoodleEventInbox } from '@/db/entities/moodle-event-inbox.entity';
import { MoodleSyncRun } from '@/db/entities/moodle-sync-run.entity';
import { MoodleTermRule } from '@/db/entities/moodle-term-rule.entity';
import { Term } from '@/db/entities/term.entity';
import {
  type AttendanceMark,
  EvaluationTrigger,
  ImportBatchStatus,
  ImportSource,
  type MoodleSyncTrigger,
} from '@/db/enums';
import { writeAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { type EvaluationEnqueuer } from '@/modules/rule-engine/services/evaluation-queue';
import {
  automaticAsOf,
  requestEvaluation,
} from '@/modules/rule-engine/services/evaluation-run.service';
import { isMoodleUnreachable, type MoodleClient } from '../moodle/client';
import { type StudentResolver } from '../moodle/dataset';
import { courseFingerprint, fetchCourseSnapshot } from '../moodle/fetch-course';
import { unconfirmedAcronyms } from '../types/dataset/dataset.import';
import { listBatchStatusMaps } from './attendance-status-map.service';
import { applySchoolSymbols, rememberSymbols, symbolKey } from './attendance-symbol.service';
import { confirmImportBatch, discardImportBatch } from './import-batch.service';
import { enqueueImportJob, type ImportEnqueuer } from './import-queue';
import { HIGH_ERROR_RATE, readSummary } from './import-summary';
import {
  describeMoodleError,
  getMoodleClientFromEnv,
  probeMoodle,
  recordMoodleDown,
} from './moodle-connection.service';
import {
  enqueueMoodleFlush,
  EVENT_FLUSH_MS,
  type MoodleDueJob,
  type MoodleFlushEnqueuer,
} from './moodle-queue';
import { listMoodleBatches, notifyMoodleReview, staleSections } from './moodle-review.service';
import { discoverMoodleCourses } from './moodle-rule.service';
import {
  buildStudentResolver,
  createSyncRun,
  failInterruptedMoodleRuns,
  MAX_UNREACHABLE_COURSES,
  type RunMoodleSyncDeps,
  runMoodleSync,
} from './moodle-sync.service';
import { ensureMoodleSystemUser } from './moodle-system-user';

export interface MoodleAutoDeps extends RunMoodleSyncDeps {
  /** Đánh giá sau khi lần đồng bộ không tạo lô (job hạn nộp, lịch đêm). */
  enqueueEvaluation?: EvaluationEnqueuer;
  /** Chỉ xét 1 học kỳ (test; mặc định mọi học kỳ chưa chốt có khóa Tự động). */
  termId?: string;
}

type LinkFilter = Partial<Pick<MoodleCourseLink, 'termId' | 'moodleCourseId'>>;

/** Lớp đang bật (cả Tự động và Thủ công) của các học kỳ chưa chốt. */
async function enabledLinks(where: LinkFilter = {}): Promise<MoodleCourseLink[]> {
  const links = await (await getDataSource()).getRepository(MoodleCourseLink).find({
    where: { ...where, enabled: true },
    relations: { term: true },
    order: { sectionCode: 'ASC' },
  });
  return links.filter((l) => !l.term?.closedAt);
}

const autoLinks = async (where: LinkFilter = {}) =>
  (await enabledLinks(where)).filter((l) => l.syncMode === 'AUTO');

// ── Sự kiện từ plugin local_ewars ───────────────────────────────────────────────────────

export interface MoodleEventInput {
  eventId: string;
  eventName: string;
  moodleCourseId: number;
  objectId: number | null;
  occurredAt: Date;
}

/**
 * Ghi nhận 1 sự kiện (đã kiểm HMAC ở route). Nhận trùng (`eventId` đã có) → `duplicate`. Khóa Tự
 * động → đánh dấu "có sự kiện" + đặt job gom 30 giây của học kỳ.
 */
export async function recordMoodleEvent(
  event: MoodleEventInput,
  now = new Date(),
  enqueueFlush: MoodleFlushEnqueuer = enqueueMoodleFlush,
): Promise<{ duplicate: boolean; queuedTerms: string[] }> {
  const dataSource = await getDataSource();
  const links = await autoLinks({ moodleCourseId: event.moodleCourseId });
  const inserted: unknown[] = await dataSource.query(
    `INSERT INTO moodle_event_inbox (event_id, event_name, moodle_course_id, object_id, occurred_at, outcome)
     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (event_id) DO NOTHING RETURNING event_id`,
    [
      event.eventId,
      event.eventName,
      event.moodleCourseId,
      event.objectId,
      event.occurredAt,
      links.length > 0 ? 'QUEUED' : 'IGNORED',
    ],
  );
  if (inserted.length === 0) return { duplicate: true, queuedTerms: [] };
  if (links.length === 0) return { duplicate: false, queuedTerms: [] };
  await dataSource
    .getRepository(MoodleCourseLink)
    .update({ id: In(links.map((l) => l.id)), pendingEventAt: IsNull() }, { pendingEventAt: now });
  const terms = [...new Set(links.map((l) => l.termId))];
  for (const termId of terms) await enqueueFlush(termId, now);
  return { duplicate: false, queuedTerms: terms };
}

async function startAutoRun(
  termId: string,
  trigger: MoodleSyncTrigger,
  linkIds: string[],
  deps: MoodleAutoDeps,
): Promise<MoodleSyncRun> {
  const requestedBy = await ensureMoodleSystemUser();
  const runId = await createSyncRun(
    { termId, trigger, mode: 'AUTO', requestedBy, linkIds },
    linkIds.length,
  );
  return runMoodleSync(runId, deps);
}

/** Job gom: kéo đủ các khóa Tự động của học kỳ có sự kiện chưa xử lý. */
export async function flushMoodleEvents(
  termId: string,
  deps: MoodleAutoDeps = {},
): Promise<MoodleSyncRun | null> {
  // Giờ thật (không phải mốc dữ liệu `deps.now`): sự kiện đến sau lúc này để lần gom sau.
  const now = new Date();
  const links = (await autoLinks({ termId })).filter(
    (l) => l.pendingEventAt && l.pendingEventAt <= now,
  );
  if (links.length === 0) return null;
  await (
    await getDataSource()
  )
    .getRepository(MoodleCourseLink)
    .update(
      { id: In(links.map((l) => l.id)), pendingEventAt: LessThanOrEqual(now) },
      { pendingEventAt: null },
    );
  return startAutoRun(
    termId,
    'EVENT',
    links.map((l) => l.id),
    deps,
  );
}

/** Đánh giá học kỳ khi dữ liệu không đổi nhưng thời gian trôi (hạn nộp đã qua). */
async function evaluateTerm(termId: string, deps: MoodleAutoDeps): Promise<string | null> {
  const term = await (await getDataSource()).getRepository(Term).findOneByOrFail({ termId });
  return requestEvaluation(
    {
      termId,
      courseId: null,
      trigger: EvaluationTrigger.SCHEDULED,
      asOf: automaticAsOf(term, deps.now),
      actorId: null,
      importBatchId: null,
    },
    deps.enqueueEvaluation,
  );
}

// ── Lịch 10 phút (dò dấu vân tay) + mỗi đêm ───────────────────────────────────────────

/**
 * Dò 1 khóa: chỉ gọi ảnh chụp (không kéo nhật ký). Trả `true` khi khác lần kéo đủ gần nhất. Đọc được →
 * xóa lỗi cũ ngay; lớp Thủ công chỉ ghi "Moodle có dữ liệu mới", chờ Admin bấm đồng bộ.
 */
async function probeCourse(
  link: MoodleCourseLink,
  client: MoodleClient,
  resolver: StudentResolver,
  now: Date,
): Promise<boolean> {
  const repo = (await getDataSource()).getRepository(MoodleCourseLink);
  try {
    const snapshot = await fetchCourseSnapshot(client, link.moodleCourseId);
    const resolved = [...new Set(snapshot.students.flatMap((u) => resolver(u) ?? []))];
    const fingerprint = courseFingerprint(snapshot, resolved);
    const changed = fingerprint !== link.fingerprint;
    await repo.update(
      { id: link.id },
      {
        lastCheckedAt: now,
        lastError: null,
        ...(link.syncMode === 'MANUAL'
          ? { moodleChangedAt: changed ? (link.moodleChangedAt ?? now) : null }
          : {}),
      },
    );
    return changed;
  } catch (error) {
    if (isMoodleUnreachable(error)) throw error;
    const message = describeMoodleError(error);
    logger.warn({ linkId: link.id, err: message }, 'đồng bộ Moodle: lỗi dò thay đổi');
    await repo.update({ id: link.id }, { lastCheckedAt: now, lastError: message });
    return false;
  }
}

/** Sự kiện chờ quá lâu = job gom bị mất (VD Redis khởi động lại) → coi như có thay đổi. */
const lostEvent = (l: MoodleCourseLink) =>
  l.pendingEventAt !== null && Date.now() - l.pendingEventAt.getTime() > 4 * EVENT_FLUSH_MS;

/** Dò mọi lớp đang bật; trả lớp Tự động có thay đổi theo học kỳ. Moodle ngừng trả lời → dừng dò. */
async function changedLinks(
  links: readonly MoodleCourseLink[],
  deps: { client: MoodleClient; resolver: StudentResolver; now: Date },
): Promise<Map<string, string[]>> {
  const changed = new Map<string, string[]>();
  let failures = 0;
  for (const link of links) {
    const auto = link.syncMode === 'AUTO';
    try {
      const differs =
        (auto && lostEvent(link)) ||
        (await probeCourse(link, deps.client, deps.resolver, deps.now));
      failures = 0;
      if (auto && differs) {
        changed.set(link.termId, [...(changed.get(link.termId) ?? []), link.id]);
      }
    } catch (error) {
      failures += 1;
      logger.warn({ linkId: link.id, err: describeMoodleError(error) }, 'dò Moodle: không trả lời');
      if (failures < MAX_UNREACHABLE_COURSES) continue;
      await recordMoodleDown(describeMoodleError(error));
      break;
    }
  }
  return changed;
}

/**
 * Lịch 10 phút: gọi thử Moodle → nhận lớp mới theo quy tắc → dò dấu vân tay từng lớp; học kỳ nào có lớp
 * đổi → 1 lần đồng bộ `SCHEDULED`. Moodle không trả lời → dừng ngay (chuông Admin 1 lần / sự cố).
 */
export async function pollMoodleCourses(deps: MoodleAutoDeps = {}): Promise<MoodleSyncRun[]> {
  await failInterruptedMoodleRuns();
  await retryAutoConfirm(deps.enqueueImport);
  const filter = deps.termId ? { termId: deps.termId } : {};
  const rules = await (
    await getDataSource()
  )
    .getRepository(MoodleTermRule)
    .existsBy({ ...filter, autoLink: true });
  if (!rules && (await enabledLinks(filter)).length === 0) return [];
  const client = deps.client ?? getMoodleClientFromEnv();
  if (!(await probeMoodle(client))) return [];
  await discoverMoodleCourses({ client, termId: deps.termId });
  const resolver = deps.resolver ?? (await buildStudentResolver());
  const changed = await changedLinks(await enabledLinks(filter), {
    client,
    resolver,
    now: deps.now ?? new Date(),
  });
  const runs: MoodleSyncRun[] = [];
  for (const [termId, linkIds] of changed) {
    runs.push(await startAutoRun(termId, 'SCHEDULED', linkIds, { ...deps, client, resolver }));
  }
  return runs;
}

/** Mỗi đêm: kéo đủ mọi khóa Tự động (vá sự kiện bị lỡ) rồi đánh giá học kỳ. */
export async function runNightlyMoodleSync(deps: MoodleAutoDeps = {}): Promise<MoodleSyncRun[]> {
  const byTerm = new Map<string, string[]>();
  for (const link of await autoLinks(deps.termId ? { termId: deps.termId } : {})) {
    byTerm.set(link.termId, [...(byTerm.get(link.termId) ?? []), link.id]);
  }
  const runs: MoodleSyncRun[] = [];
  for (const [termId, linkIds] of byTerm) {
    const run = await startAutoRun(termId, 'NIGHTLY', linkIds, deps);
    if (run.status !== 'STAGED') await evaluateTerm(termId, deps);
    runs.push(run);
  }
  return runs;
}

/**
 * Job hạn nộp (hạn + 5 phút): khóa vẫn Tự động và hạn vẫn đúng (giảng viên chưa đổi) → kéo lại khóa
 * (bắt bài nộp phút chót) → đánh giá. Không có gì mới để nạp vẫn đánh giá: "không nộp" đến từ thời
 * gian trôi, không từ dữ liệu (docs/tich-hop-moodle.md 4c).
 */
export async function runMoodleDueJob(
  job: MoodleDueJob,
  deps: MoodleAutoDeps = {},
): Promise<{ skipped: string } | { runId: string; evaluationRunId: string | null }> {
  const link = await (
    await getDataSource()
  )
    .getRepository(MoodleCourseLink)
    .findOne({ where: { id: job.linkId }, relations: { term: true } });
  if (!link || !link.enabled || link.syncMode !== 'AUTO' || link.term?.closedAt) {
    return { skipped: 'khóa không còn ở chế độ Tự động' };
  }
  const activity = link.seenActivities.find((a) => a.kind === job.kind && a.id === job.activityId);
  if (!activity?.dues?.includes(job.dueAt)) return { skipped: 'hạn nộp đã đổi' };
  const run = await startAutoRun(link.termId, 'DUE_DATE', [link.id], deps);
  const evaluationRunId = run.status === 'STAGED' ? null : await evaluateTerm(link.termId, deps);
  return { runId: run.id, evaluationRunId };
}

// ── Tự xác nhận ─────────────────────────────────────────────────────────────────────────

/**
 * Sau bước kiểm tra (lô `STAGED`): lô Moodle của lần đồng bộ Tự động, tỷ lệ lỗi ≤ 10% → hệ thống tự
 * xác nhận. > 10% hoặc có ký hiệu điểm danh chưa từng gặp ở trường → giữ chờ, trang Kết nối nêu ở mục
 * "Cần xử lý".
 */
export async function autoConfirmMoodleBatch(
  batchId: string,
  enqueue: ImportEnqueuer = enqueueImportJob,
): Promise<'CONFIRMED' | 'NEEDS_REVIEW' | 'NOT_AUTO'> {
  const dataSource = await getDataSource();
  const batch = await dataSource.getRepository(ImportBatch).findOneBy({ id: batchId });
  if (
    !batch ||
    batch.source !== ImportSource.MOODLE ||
    batch.status !== ImportBatchStatus.STAGED ||
    readSummary(batch.summary).confirmedAt
  ) {
    return 'NOT_AUTO';
  }
  const run = await dataSource
    .getRepository(MoodleSyncRun)
    .createQueryBuilder('r')
    .where('r.mode = :mode', { mode: 'AUTO' })
    .andWhere('EXISTS (SELECT 1 FROM jsonb_each_text(r.batch_ids) e WHERE e.value = :batchId)', {
      batchId,
    })
    .getOne();
  if (!run) return 'NOT_AUTO';
  const errorRate = batch.totalRows === 0 ? 0 : batch.errorRows / batch.totalRows;
  if (errorRate > HIGH_ERROR_RATE) return 'NEEDS_REVIEW';
  await applySchoolSymbols(batch);
  // Giảng viên thêm ký hiệu điểm danh mới: hệ thống không tự đoán nghĩa, chờ Admin ghép.
  if ((await listBatchStatusMaps(batch)).some((m) => !m.confirmedMark)) return 'NEEDS_REVIEW';
  await confirmImportBatch(batchId, await ensureMoodleSystemUser(), enqueue);
  return 'CONFIRMED';
}

/** Đợt nhập Moodle vừa kiểm tra xong mà hệ thống không tự nhập được → báo chuông Admin (gộp). */
export async function notifyIfBatchNeedsReview(
  batchId: string,
  outcome: 'CONFIRMED' | 'NEEDS_REVIEW' | 'NOT_AUTO',
): Promise<void> {
  if (outcome === 'CONFIRMED') return;
  const batch = await (await getDataSource()).getRepository(ImportBatch).findOneBy({ id: batchId });
  const rejected = batch?.status === ImportBatchStatus.REJECTED;
  if (!batch?.termId || batch.source !== ImportSource.MOODLE) return;
  if (outcome === 'NEEDS_REVIEW' || rejected) await notifyMoodleReview(batch.termId);
}

/**
 * Lưới an toàn: đợt nhập của lần Tự động (7 ngày gần nhất) đã kiểm tra xong mà chưa xác nhận (VD worker
 * dừng giữa 2 bước) → thử tự xác nhận lại; lớp đã có bản mới hơn được nhập → hủy bản chờ cũ. Gọi ở lịch
 * dò.
 */
export async function retryAutoConfirm(
  enqueue: ImportEnqueuer = enqueueImportJob,
): Promise<number> {
  const since = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const runs = await (await getDataSource()).getRepository(MoodleSyncRun).find({
    where: { mode: 'AUTO', createdAt: MoreThan(since) },
  });
  let confirmed = 0;
  for (const run of runs) {
    const batches = Object.entries(run.batchIds);
    if (batches.length === 0) continue;
    const stale = await staleSections(run.id);
    for (const [section, batchId] of batches) {
      if (stale.has(section)) {
        await discardImportBatch(batchId, await ensureMoodleSystemUser()).catch(() => undefined);
      } else if ((await autoConfirmMoodleBatch(batchId, enqueue)) === 'CONFIRMED') {
        confirmed += 1;
      } else {
        await reloadLostBatch(batchId, enqueue);
      }
    }
  }
  return confirmed;
}

// ── Ký hiệu điểm danh lạ: xác nhận 1 lần cho mọi lớp ─────────────────────────────────────

export interface PendingSymbolDto {
  acronym: string;
  description: string | null;
  suggested: 'P' | 'L' | 'E' | 'A' | null;
  /** Mã các lớp đang chờ vì ký hiệu này. */
  sectionCodes: string[];
}

/** Đợt nhập Moodle đang chờ (chưa xác nhận) của học kỳ. */
async function waitingBatches(termId: string): Promise<ImportBatch[]> {
  const open = await listMoodleBatches(termId, [ImportBatchStatus.STAGED]);
  const ids = open.filter((b) => !b.confirmed).map((b) => b.batchId);
  if (ids.length === 0) return [];
  return (await getDataSource()).getRepository(ImportBatch).findBy({ id: In(ids) });
}

/** Ký hiệu chưa rõ nghĩa của học kỳ, gộp theo ký hiệu + mô tả. */
export async function listPendingSymbols(termId: string): Promise<PendingSymbolDto[]> {
  const em = (await getDataSource()).manager;
  const byKey = new Map<string, PendingSymbolDto>();
  for (const batch of await waitingBatches(termId)) {
    for (const m of await unconfirmedAcronyms(em, batch)) {
      const key = symbolKey(m.acronym, m.description);
      const item = byKey.get(key) ?? {
        acronym: m.acronym,
        description: m.description,
        suggested: m.suggested,
        sectionCodes: [],
      };
      if (!item.sectionCodes.includes(m.sectionCode)) item.sectionCodes.push(m.sectionCode);
      byKey.set(key, item);
    }
  }
  return [...byKey.values()].sort((a, b) => a.acronym.localeCompare(b.acronym));
}

/**
 * Admin xác nhận nghĩa của ký hiệu lạ 1 lần cho mọi lớp đang chờ + ghi vào bảng chung của trường; đợt
 * nhập Tự động đủ điều kiện thì nhập luôn. Trả số lớp vừa được nhập tiếp.
 */
export async function confirmMoodleSymbols(
  termId: string,
  entries: readonly { acronym: string; description: string | null; mark: AttendanceMark }[],
  actorId: string,
  enqueue: ImportEnqueuer = enqueueImportJob,
): Promise<{ confirmed: number; released: number }> {
  const wanted = new Map(entries.map((e) => [symbolKey(e.acronym, e.description), e.mark]));
  const batches = await waitingBatches(termId);
  const rows = await (
    await getDataSource()
  ).transaction(async (em) => {
    const found = new Map<string, Partial<AttendanceStatusMap> & { mark: AttendanceMark }>();
    for (const batch of batches) {
      for (const m of await unconfirmedAcronyms(em, batch)) {
        const mark = wanted.get(symbolKey(m.acronym, m.description));
        if (!mark) continue;
        found.set(`${m.sectionCode}|${m.acronym}`, {
          termId,
          sectionCode: m.sectionCode,
          acronym: m.acronym,
          description: m.description,
          mark,
          guessed: m.suggested === mark,
          confirmedBy: actorId,
          confirmedAt: new Date(),
        });
      }
    }
    const maps = [...found.values()];
    if (maps.length === 0) return 0;
    await em
      .createQueryBuilder()
      .insert()
      .into(AttendanceStatusMap)
      .values(maps)
      .orIgnore()
      .execute();
    await rememberSymbols(em, termId, entries, actorId);
    await writeAuditLog(
      {
        actorId,
        action: 'ATTENDANCE_STATUS_MAP_CONFIRMED',
        targetType: 'Term',
        targetId: termId,
        detail: {
          termId,
          symbols: entries.map((e) => `${e.acronym} (${e.description ?? ''})=${e.mark}`),
          sections: [...new Set(maps.map((m) => m.sectionCode))].slice(0, 200),
        },
      },
      em,
    );
    return maps.length;
  });
  if (rows === 0) {
    throw new AppError(
      'INVALID_INPUT',
      'Không còn lớp nào chờ các ký hiệu này. Hãy tải lại trang.',
    );
  }
  let released = 0;
  for (const batch of batches) {
    if ((await autoConfirmMoodleBatch(batch.id, enqueue)) === 'CONFIRMED') released += 1;
  }
  return { confirmed: entries.length, released };
}

/** Lô đã xác nhận > 2 phút mà vẫn `STAGED` = job nạp bị mất (worker dừng) → đưa lại (nạp idempotent). */
async function reloadLostBatch(batchId: string, enqueue: ImportEnqueuer): Promise<void> {
  const batch = await (await getDataSource()).getRepository(ImportBatch).findOneBy({ id: batchId });
  const confirmedAt = batch ? readSummary(batch.summary).confirmedAt : undefined;
  if (batch?.status !== ImportBatchStatus.STAGED || !confirmedAt) return;
  if (Date.now() - new Date(confirmedAt).getTime() < 2 * 60_000) return;
  logger.warn(
    { batchId },
    'đồng bộ Moodle: đợt nhập đã xác nhận chưa được nhập, đưa lại vào hàng đợi',
  );
  await enqueue('load', batchId);
}

/** Dọn hộp thư sự kiện cũ (> 30 ngày) — gọi từ job dọn dẹp hằng ngày. */
export async function pruneMoodleEventInbox(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
  const result = await (
    await getDataSource()
  )
    .getRepository(MoodleEventInbox)
    .delete({ receivedAt: LessThanOrEqual(cutoff), eventId: Not(IsNull()) });
  return result.affected ?? 0;
}
