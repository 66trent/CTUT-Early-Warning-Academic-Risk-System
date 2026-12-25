/**
 * Đợt nhập từ Moodle đang chờ (docs/rules/12): xét theo TỪNG LỚP (Phase 18b) — lớp nào sẵn sàng thì nhập,
 * lớp vướng ký hiệu lạ / dữ liệu đã cũ thì giữ lại và nêu tên.
 */
import { In } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { MoodleCourseLink } from '@/db/entities/moodle-course-link.entity';
import { MoodleSyncRun } from '@/db/entities/moodle-sync-run.entity';
import { Term } from '@/db/entities/term.entity';
import { ImportBatchStatus, type MoodleSyncMode, type MoodleSyncStatus } from '@/db/enums';
import { writeAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { notifyAdmins } from '@/modules/alerts/services/update-notification.service';
import { applySchoolSymbols } from './attendance-symbol.service';
import { listBatchStatusMaps } from './attendance-status-map.service';
import { confirmImportBatch, discardImportBatch } from './import-batch.service';
import { enqueueImportJob, type ImportEnqueuer } from './import-queue';
import { HIGH_ERROR_RATE, readSummary } from './import-summary';

export const OPEN_RUN_STATUSES: readonly MoodleSyncStatus[] = ['QUEUED', 'RUNNING'];

/** 1 đợt nhập Moodle chưa nhập xong của học kỳ, kèm lớp + lần đồng bộ sinh ra nó. */
export interface OpenMoodleBatch {
  runId: string;
  mode: MoodleSyncMode;
  sectionCode: string;
  batchId: string;
  status: ImportBatchStatus;
  confirmed: boolean;
  totalRows: number;
  errorRows: number;
  errorMessage: string | null;
  createdAt: Date;
}

/** Đợt nhập Moodle mới nhất trước; `statuses` mặc định = đang tải lên / kiểm tra / chờ xác nhận. */
export async function listMoodleBatches(
  termId: string,
  statuses: readonly ImportBatchStatus[] = [
    ImportBatchStatus.UPLOADING,
    ImportBatchStatus.VALIDATING,
    ImportBatchStatus.STAGED,
  ],
): Promise<OpenMoodleBatch[]> {
  return (await getDataSource()).query<OpenMoodleBatch[]>(
    `SELECT r.id AS "runId", r.mode, e.key AS "sectionCode", b.id AS "batchId", b.status,
            (b.summary->>'confirmedAt') IS NOT NULL AS confirmed, b.total_rows AS "totalRows",
            b.error_rows AS "errorRows", b.error_message AS "errorMessage", b.created_at AS "createdAt"
     FROM moodle_sync_runs r
     CROSS JOIN LATERAL jsonb_each_text(r.batch_ids) e
     JOIN import_batches b ON b.id = e.value::uuid
     WHERE r.term_id = $1 AND b.status::text = ANY($2::text[])
     ORDER BY b.created_at DESC`,
    [termId, statuses],
  );
}

/** Đang chờ Admin (chưa xác nhận) hoặc còn đang kiểm tra. */
const isWaiting = (b: OpenMoodleBatch) => !b.confirmed;

/** Lớp Thủ công còn dữ liệu chờ xác nhận → không đọc chồng lên. */
export async function sectionsAwaitingConfirm(termId: string): Promise<Set<string>> {
  const batches = await listMoodleBatches(termId);
  return new Set(
    batches.filter((b) => b.mode === 'MANUAL' && isWaiting(b)).map((b) => b.sectionCode),
  );
}

/** Hủy đợt nhập chờ của các lớp (đã có / sắp có bản đọc mới hơn thay thế). Trả số đợt đã hủy. */
export async function discardWaitingBatches(
  termId: string,
  sectionCodes: readonly string[],
  actorId: string,
  options: { except?: string; mode?: MoodleSyncMode } = {},
): Promise<number> {
  const wanted = new Set(sectionCodes);
  let discarded = 0;
  for (const b of await listMoodleBatches(termId, [ImportBatchStatus.STAGED])) {
    if (!wanted.has(b.sectionCode) || !isWaiting(b) || b.batchId === options.except) continue;
    if (options.mode && b.mode !== options.mode) continue;
    // Admin vừa xác nhận đúng lúc này → đợt đó thắng, không hủy.
    const done = await discardImportBatch(b.batchId, actorId).then(
      () => true,
      () => false,
    );
    if (done) discarded += 1;
  }
  return discarded;
}

/**
 * Lớp mà lần đồng bộ MỚI HƠN đã xác nhận / nhập dữ liệu → dữ liệu chờ của lần này đã cũ (nhập sẽ ghi
 * đè dữ liệu mới bằng dữ liệu cũ — Phase 10c, xét từng lớp từ Phase 18b).
 */
export async function staleSections(runId: string): Promise<Set<string>> {
  const rows = await (
    await getDataSource()
  ).query<{ section: string }[]>(
    `SELECT DISTINCT e.key AS section
     FROM moodle_sync_runs me
     JOIN moodle_sync_runs r ON r.term_id = me.term_id AND r.id <> me.id AND r.created_at >= me.created_at
     CROSS JOIN LATERAL jsonb_each_text(r.batch_ids) e
     JOIN import_batches b ON b.id = e.value::uuid
     WHERE me.id = $1 AND me.batch_ids ? e.key
       AND (b.status IN ('LOADED', 'RECONCILED')
            OR (b.status = 'STAGED' AND b.summary->>'confirmedAt' IS NOT NULL))`,
    [runId],
  );
  return new Set(rows.map((r) => r.section));
}

async function requireRun(runId: string): Promise<{
  run: MoodleSyncRun;
  batches: { sectionCode: string; batch: ImportBatch }[];
}> {
  const dataSource = await getDataSource();
  const run = await dataSource.getRepository(MoodleSyncRun).findOneBy({ id: runId });
  if (!run) throw new AppError('SYNC_NOT_FOUND', 'Không tìm thấy lần đồng bộ.');
  const ids = Object.values(run.batchIds);
  const found = ids.length
    ? await dataSource.getRepository(ImportBatch).find({ where: { id: In(ids) } })
    : [];
  const byId = new Map(found.map((b) => [b.id, b]));
  return {
    run,
    batches: Object.entries(run.batchIds).flatMap(([sectionCode, id]) => {
      const batch = byId.get(id);
      return batch ? [{ sectionCode, batch }] : [];
    }),
  };
}

export type HeldReason = 'SYNC_STALE' | 'STATUS_MAP_UNCONFIRMED' | 'SYNC_VALIDATING';
const HELD_MESSAGES: Record<HeldReason, string> = {
  SYNC_STALE:
    'Đã có lần đồng bộ mới hơn được nhập cho lớp học phần này, dữ liệu đang chờ đã cũ. Hãy Hủy rồi Đồng bộ lại.',
  STATUS_MAP_UNCONFIRMED:
    'Có ký hiệu điểm danh chưa rõ nghĩa. Hãy xác nhận ký hiệu ở mục Cần xử lý rồi nhập.',
  SYNC_VALIDATING: 'Dữ liệu đang được kiểm tra, chờ vài giây rồi xác nhận.',
};

export interface ConfirmMoodleResult {
  confirmed: number;
  held: { sectionCode: string; reason: HeldReason }[];
}

const isPending = (b: Pick<ImportBatch, 'status' | 'summary'>) =>
  b.status === ImportBatchStatus.STAGED && !readSummary(b.summary).confirmedAt;

/**
 * "Xác nhận nhập" 1 lần đồng bộ: nhập mọi lớp sẵn sàng, giữ lại lớp vướng. Không lớp nào nhập được → báo
 * đúng lý do. `sectionCode`: chỉ 1 lớp.
 */
export async function confirmMoodleSync(
  runId: string,
  actorId: string,
  enqueue: ImportEnqueuer = enqueueImportJob,
  sectionCode?: string,
): Promise<ConfirmMoodleResult> {
  const { batches } = await requireRun(runId);
  const mine = batches.filter((b) => !sectionCode || b.sectionCode === sectionCode);
  const stale = await staleSections(runId);
  const held: ConfirmMoodleResult['held'] = [];
  const confirmed: string[] = [];
  for (const { sectionCode: section, batch } of mine) {
    if (
      batch.status === ImportBatchStatus.UPLOADING ||
      batch.status === ImportBatchStatus.VALIDATING
    ) {
      held.push({ sectionCode: section, reason: 'SYNC_VALIDATING' });
      continue;
    }
    if (!isPending(batch)) continue;
    if (stale.has(section)) {
      held.push({ sectionCode: section, reason: 'SYNC_STALE' });
      continue;
    }
    await applySchoolSymbols(batch);
    if ((await listBatchStatusMaps(batch)).some((m) => !m.confirmedMark)) {
      held.push({ sectionCode: section, reason: 'STATUS_MAP_UNCONFIRMED' });
      continue;
    }
    await confirmImportBatch(batch.id, actorId, enqueue);
    confirmed.push(batch.id);
  }
  if (confirmed.length === 0) {
    const reason = held[0]?.reason;
    if (reason) throw new AppError(reason, HELD_MESSAGES[reason]);
    throw new AppError('INVALID_STATUS', 'Không còn đợt nhập nào chờ xác nhận.');
  }
  await writeAuditLog({
    actorId,
    action: 'MOODLE_SYNC_CONFIRMED',
    targetType: 'MoodleSyncRun',
    targetId: runId,
    detail: { batchIds: confirmed, held: held.map((h) => h.sectionCode) },
  });
  return { confirmed: confirmed.length, held };
}

/** "Hủy": hủy đợt nhập chưa xác nhận của lần đồng bộ (cả lần hoặc 1 lớp). */
export async function discardMoodleSync(
  runId: string,
  actorId: string,
  sectionCode?: string,
): Promise<{ discarded: number }> {
  const { batches } = await requireRun(runId);
  const pending = batches.filter(
    (b) => isPending(b.batch) && (!sectionCode || b.sectionCode === sectionCode),
  );
  if (pending.length === 0) throw new AppError('INVALID_STATUS', 'Không còn đợt nhập nào để hủy.');
  for (const { batch } of pending) await discardImportBatch(batch.id, actorId);
  await writeAuditLog({
    actorId,
    action: 'MOODLE_SYNC_DISCARDED',
    targetType: 'MoodleSyncRun',
    targetId: runId,
    detail: { batchIds: pending.map((b) => b.batch.id) },
  });
  return { discarded: pending.length };
}

// ── Lớp cần Admin xem ───────────────────────────────────────────────────────────────────

export type ReviewReason = 'SYMBOL' | 'HIGH_ERROR' | 'REJECTED' | 'CONFIRM';
export interface ReviewBatch extends OpenMoodleBatch {
  reason: ReviewReason;
}

/**
 * Đợt nhập mới nhất của từng lớp mà hệ thống không tự nhập được: ký hiệu lạ, lỗi > 10%, bị từ chối;
 * lớp Thủ công sẵn sàng → `CONFIRM`.
 */
export async function listReviewBatches(termId: string): Promise<ReviewBatch[]> {
  const all = await listMoodleBatches(termId, Object.values(ImportBatchStatus));
  const latest = new Map<string, OpenMoodleBatch>();
  for (const b of all) if (!latest.has(b.sectionCode)) latest.set(b.sectionCode, b);
  const waiting = [...latest.values()].filter(
    (b) =>
      b.status === ImportBatchStatus.REJECTED ||
      (b.status === ImportBatchStatus.STAGED && isWaiting(b)),
  );
  const staged = waiting.filter((b) => b.status === ImportBatchStatus.STAGED);
  const batches = staged.length
    ? await (await getDataSource()).getRepository(ImportBatch).find({
        select: { id: true, termId: true, summary: true },
        where: { id: In(staged.map((b) => b.batchId)) },
      })
    : [];
  const needsSymbol = new Set<string>();
  for (const b of batches) {
    if ((await listBatchStatusMaps(b)).some((m) => !m.confirmedMark)) needsSymbol.add(b.id);
  }
  return waiting.map((b): ReviewBatch => {
    if (b.status === ImportBatchStatus.REJECTED) return { ...b, reason: 'REJECTED' };
    if (needsSymbol.has(b.batchId)) return { ...b, reason: 'SYMBOL' };
    if (b.totalRows > 0 && b.errorRows / b.totalRows > HIGH_ERROR_RATE)
      return { ...b, reason: 'HIGH_ERROR' };
    return { ...b, reason: 'CONFIRM' };
  });
}

/** Báo chuông Admin số lớp cần xem (gộp 1 thông báo chưa đọc / học kỳ). Không có lớp nào → không báo. */
export async function notifyMoodleReview(termId: string): Promise<void> {
  const dataSource = await getDataSource();
  const failing = await dataSource
    .getRepository(MoodleCourseLink)
    .createQueryBuilder('l')
    .select('l.sectionCode', 'sectionCode')
    .where('l.termId = :termId AND l.enabled = true AND l.lastError IS NOT NULL', { termId })
    .getRawMany<{ sectionCode: string }>();
  const review = (await listReviewBatches(termId)).filter((b) => b.reason !== 'CONFIRM');
  const sections = new Set([...failing, ...review].map((x) => x.sectionCode));
  if (sections.size === 0) return;
  const term = await dataSource.getRepository(Term).findOneBy({ termId });
  const notice = {
    kind: 'MOODLE_REVIEW' as const,
    title: `Moodle: ${sections.size} lớp học phần cần xem`,
    body: `${term?.termName ?? termId}: ${[...sections].sort().slice(0, 5).join(', ')}${sections.size > 5 ? '…' : ''}. Các lớp khác vẫn được nhập bình thường.`,
    link: `/admin/moodle?term=${encodeURIComponent(termId)}#can-xu-ly`,
  };
  await notifyAdmins(notice, termId);
}
