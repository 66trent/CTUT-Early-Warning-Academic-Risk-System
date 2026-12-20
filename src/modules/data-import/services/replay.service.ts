import { In } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { ImportErrorRow } from '@/db/entities/import-error-row.entity';
import { Term } from '@/db/entities/term.entity';
import { User } from '@/db/entities/user.entity';
import { ImportBatchStatus, UserAccountStatus, UserRole } from '@/db/enums';
import { writeAuditLog } from '@/lib/audit';
import { vnEndOfDay, vnStartOfDay } from '@/lib/dates';
import { AppError } from '@/lib/errors';
import {
  REPLAY_SYSTEM_USER_EMAIL,
  REPLAY_SYSTEM_USER_ID,
  REPLAY_SYSTEM_USER_NAME,
} from '@/lib/system-accounts';
import {
  type NotificationEnqueuer,
  enqueueNotificationEmails,
} from '@/modules/alerts/services/notification-queue';
import {
  prepareReplayEvaluation,
  processEvaluationRun,
} from '@/modules/rule-engine/services/evaluation-run.service';
import { packReplayBatches, type ReplayBatchFiles } from '../replay/dataset-folder';
import { countRows, sliceDataset } from '../replay/slice';
import { resolveStatusMaps, type StatusMapOverride } from '../replay/status-map';
import { replayWeek, replayWeekCount, weeksToRun } from '../replay/weeks';
import { type DatasetFileKey, type DatasetTables } from '../teacher-files/dataset-files';
import { listBatchStatusMaps, confirmStatusMaps } from './attendance-status-map.service';
import {
  confirmImportBatch,
  createImportBatch,
  discardImportBatch,
  fileChecksum,
  findLatestFileChecksums,
} from './import-batch.service';
import { loadImportBatch, validateImportBatch } from './import-processor.service';
import { type ImportEnqueuer } from './import-queue';
import { readSummary } from './import-summary';
import { type ReplayRunSummary, summarizeReplayRun } from './replay-summary.service';

/**
 * Lệnh chạy lại theo tuần (Phase 16, docs/rules/09, 12): trên học kỳ `isReplay`, mỗi tuần k cắt bộ
 * dữ liệu chuẩn tới hết tuần k → nạp qua đường nạp 2 bước (người thực hiện `SYSTEM_REPLAY`, tự xác
 * nhận) → đánh giá `REPLAY_WEEK` với asOf = hết tuần k. Chạy ngay trong tiến trình gọi (không qua
 * hàng đợi nạp / đánh giá); thư vẫn vào hàng đợi `send-notifications`.
 */
export const REPLAY_DATA_TYPE = 'COURSE_DATASET';
const HIGH_ERROR_RATE = 0.1;
const REPLAY_TERM_ID = /^CL([1-3])_(\d{4})$/;
const noEnqueue: ImportEnqueuer = () => Promise.resolve();
/** Lệnh tự đánh giá sau khi nạp đủ các lô của tuần (không dùng đánh giá tự động sau nạp). */
const noAutoEvaluation = () => Promise.resolve();

export class ReplayError extends Error {}

/** Tài khoản hệ thống `SYSTEM_REPLAY` (không đăng nhập được) — tạo nếu chưa có. */
export async function ensureReplaySystemUser(): Promise<string> {
  await (
    await getDataSource()
  )
    .createQueryBuilder()
    .insert()
    .into(User)
    .values({
      userId: REPLAY_SYSTEM_USER_ID,
      fullName: REPLAY_SYSTEM_USER_NAME,
      email: REPLAY_SYSTEM_USER_EMAIL,
      role: UserRole.ADMIN,
      accountStatus: UserAccountStatus.SUSPENDED,
      authUserId: null,
    })
    .orIgnore()
    .execute();
  return REPLAY_SYSTEM_USER_ID;
}

export interface CreateReplayTermInput {
  termId: string;
  /** `YYYY-MM-DD` ngày Việt Nam. */
  startDate: string;
  endDate: string;
}

/** Tạo học kỳ chạy lại `CL<học kỳ>_<năm>` (không đặt làm học kỳ hiện tại) — docs/rules/09. */
export async function createReplayTerm(input: CreateReplayTermInput): Promise<Term> {
  const match = REPLAY_TERM_ID.exec(input.termId);
  if (!match) {
    throw new ReplayError(
      `Mã học kỳ chạy lại phải dạng CL<học kỳ 1–3>_<năm bắt đầu năm học>, VD CL2_2026 (nhận "${input.termId}").`,
    );
  }
  const [semester, year] = [Number(match[1]), Number(match[2])];
  const startDate = vnStartOfDay(input.startDate);
  const endDate = vnEndOfDay(input.endDate);
  if (endDate <= startDate) throw new ReplayError('Ngày kết thúc phải sau ngày bắt đầu.');
  const actorId = await ensureReplaySystemUser();
  const dataSource = await getDataSource();
  return dataSource.transaction(async (em) => {
    if (await em.existsBy(Term, { termId: input.termId })) {
      throw new ReplayError(`Đã có học kỳ ${input.termId} — bỏ --tao để dùng học kỳ này.`);
    }
    await em.insert(Term, {
      termId: input.termId,
      termName: `Học kỳ ${semester}, ${year}–${year + 1} (chạy lại)`,
      academicYear: `${year}-${year + 1}`,
      startDate,
      endDate,
      isCurrent: false,
      closedAt: null,
      isReplay: true,
      replayWeek: null,
      replayDatasetRef: null,
    });
    await writeAuditLog(
      {
        actorId,
        action: 'TERM_CREATED',
        targetType: 'Term',
        targetId: input.termId,
        detail: { startDate: input.startDate, endDate: input.endDate, isReplay: true },
      },
      em,
    );
    return em.findOneByOrFail(Term, { termId: input.termId });
  });
}

/** Học kỳ chạy lại + số tuần; học kỳ thường / không có → lỗi (lệnh không đụng học kỳ thường). */
export async function getReplayTerm(termId: string): Promise<{ term: Term; weekCount: number }> {
  const term = await (await getDataSource()).getRepository(Term).findOneBy({ termId });
  if (!term) {
    throw new ReplayError(
      `Chưa có học kỳ ${termId}. Tạo bằng: --tao --bat-dau YYYY-MM-DD --ket-thuc YYYY-MM-DD`,
    );
  }
  if (!term.isReplay) {
    throw new ReplayError(`${term.termName} là học kỳ thường — lệnh chạy lại chỉ dùng học kỳ CL….`);
  }
  if (term.closedAt) throw new ReplayError(`${term.termName} đã chốt.`);
  return { term, weekCount: replayWeekCount(term.startDate, term.endDate) };
}

export async function setReplayDatasetRef(termId: string, ref: string): Promise<void> {
  await (
    await getDataSource()
  )
    .getRepository(Term)
    .update({ termId }, { replayDatasetRef: ref.slice(0, 255) });
}

export interface ReplayBatchResult {
  batchId: string | null;
  sections: string[];
  rows: number;
  /** true = file y hệt lần nạp gần nhất → không nạp lại. */
  unchanged: boolean;
  inserted: number;
  updated: number;
  errorRows: number;
  statusMaps: { sectionCode: string; acronym: string; mark: string; source: 'flag' | 'guess' }[];
}

export interface ReplayWeekResult {
  week: number;
  asOf: Date;
  rowsByFile: Record<DatasetFileKey, number>;
  batches: ReplayBatchResult[];
  runId: string;
  summary: ReplayRunSummary;
}

export interface RunReplayWeekInput {
  termId: string;
  week: number;
  tables: DatasetTables;
  overrides?: readonly StatusMapOverride[];
  notify?: NotificationEnqueuer;
}

/** Chạy 1 tuần: cắt → nạp (lô chưa đổi thì bỏ qua) → đánh giá → ghi tuần đã chạy + Audit Log. */
export async function runReplayWeek(input: RunReplayWeekInput): Promise<ReplayWeekResult> {
  const { term, weekCount } = await getReplayTerm(input.termId);
  // Chỉ chạy lại tuần đã chạy hoặc tuần kế tiếp: lùi tuần làm DB có dữ liệu sau mốc, nhảy tuần làm
  // thiếu lần đánh giá của tuần giữa (lệnh tự chạy bù lần lượt — `weeksToRun`).
  const plan = weeksToRun(term.replayWeek, input.week, weekCount);
  if (!plan.ok) throw new ReplayError(plan.message);
  if (plan.weeks.length > 1) {
    throw new ReplayError(
      `Chạy tuần ${plan.weeks[0]} trước (đã chạy tới tuần ${term.replayWeek ?? 0}).`,
    );
  }
  const actorId = await ensureReplaySystemUser();
  const { asOf } = replayWeek(term.startDate, input.week);
  const sliced = sliceDataset(input.tables, asOf, term.termId);
  await settleLeftoverBatches(term.termId, actorId);
  const batches: ReplayBatchResult[] = [];
  for (const pack of packReplayBatches(sliced)) {
    batches.push(await importPack(term.termId, pack, actorId, input.overrides ?? []));
  }
  const runId = await prepareReplayEvaluation({
    termId: term.termId,
    week: input.week,
    asOf,
    actorId,
    importBatchId: [...batches].reverse().find((b) => b.batchId)?.batchId ?? null,
  });
  await processEvaluationRun(runId, input.notify ?? enqueueNotificationEmails);
  await finishWeek(term.termId, input.week, asOf, runId, batches, actorId);
  return {
    week: input.week,
    asOf,
    rowsByFile: countRows(sliced),
    batches,
    runId,
    summary: await summarizeReplayRun(runId),
  };
}

/**
 * Lô của lần chạy trước bị dừng giữa chừng: đã xác nhận → nạp nốt; chưa → hủy. Sau bước này "lô mới
 * nhất" để so file chỉ còn lô đã nạp xong.
 */
async function settleLeftoverBatches(termId: string, actorId: string): Promise<void> {
  const leftovers = await (await getDataSource()).getRepository(ImportBatch).find({
    where: {
      termId,
      dataType: REPLAY_DATA_TYPE,
      status: In([
        ImportBatchStatus.UPLOADING,
        ImportBatchStatus.VALIDATING,
        ImportBatchStatus.STAGED,
      ]),
    },
    order: { createdAt: 'ASC' },
  });
  for (const batch of leftovers) {
    if (batch.status === ImportBatchStatus.STAGED && readSummary(batch.summary).confirmedAt) {
      await loadImportBatch(batch.id, { retried: true, afterReconciled: noAutoEvaluation });
    } else if (batch.status !== ImportBatchStatus.VALIDATING) {
      await discardImportBatch(batch.id, actorId);
    } else {
      await (
        await getDataSource()
      )
        .getRepository(ImportBatch)
        .update(
          { id: batch.id },
          { status: ImportBatchStatus.REJECTED, errorMessage: 'Lệnh chạy lại bị dừng giữa chừng.' },
        );
    }
  }
}

/** Nạp 1 lô của tuần qua đường nạp 2 bước; file y hệt lần nạp gần nhất → bỏ qua. */
async function importPack(
  termId: string,
  pack: ReplayBatchFiles,
  actorId: string,
  overrides: readonly StatusMapOverride[],
): Promise<ReplayBatchResult> {
  const base = { sections: pack.sections, rows: pack.rows, statusMaps: [] };
  const latest = await findLatestFileChecksums(
    pack.files.map((f) => f.fileName),
    REPLAY_DATA_TYPE,
    termId,
  );
  if (pack.files.every((f) => latest.get(f.fileName) === fileChecksum(f.data))) {
    return { ...base, batchId: null, unchanged: true, inserted: 0, updated: 0, errorRows: 0 };
  }
  const { batchId } = await createImportBatch(
    { dataType: REPLAY_DATA_TYPE, termId, courseId: null, parentBatchId: null, files: pack.files },
    actorId,
    noEnqueue,
  );
  await validateImportBatch(batchId);
  const staged = await mustBe(batchId, ImportBatchStatus.STAGED);
  if (staged.totalRows > 0 && staged.errorRows / staged.totalRows > HIGH_ERROR_RATE) {
    await discardImportBatch(batchId, actorId);
    throw new ReplayError(
      `Đợt nhập có ${staged.errorRows}/${staged.totalRows} dòng lỗi (> 10%) — đã hủy, chưa nạp.\n${await describeErrors(batchId)}`,
    );
  }
  const statusMaps = await confirmReplayStatusMaps(staged, actorId, overrides);
  await confirmImportBatch(batchId, actorId, noEnqueue);
  await loadImportBatch(batchId, { retried: false, afterReconciled: noAutoEvaluation });
  const loaded = await mustBe(batchId, ImportBatchStatus.RECONCILED);
  const summary = readSummary(loaded.summary);
  return {
    ...base,
    batchId,
    unchanged: false,
    inserted: summary.inserted ?? 0,
    updated: summary.updated ?? 0,
    errorRows: loaded.errorRows,
    statusMaps,
  };
}

/** Ký hiệu điểm danh chưa xác nhận: tự xác nhận khi đoán được / có cờ; còn thiếu → hủy lô, dừng. */
async function confirmReplayStatusMaps(
  batch: ImportBatch,
  actorId: string,
  overrides: readonly StatusMapOverride[],
): Promise<ReplayBatchResult['statusMaps']> {
  const { entries, unresolved } = resolveStatusMaps(await listBatchStatusMaps(batch), overrides);
  if (unresolved.length > 0) {
    await discardImportBatch(batch.id, actorId);
    const list = unresolved
      .map((u) => `  ${u.sectionCode}: "${u.acronym}"${u.description ? ` (${u.description})` : ''}`)
      .join('\n');
    throw new ReplayError(
      `Có ký hiệu điểm danh không đoán được trạng thái — đã hủy đợt nhập:\n${list}\nThêm cờ, VD: --ky-hieu "${unresolved[0]?.sectionCode}:${unresolved[0]?.acronym}=A" (P có mặt, L trễ, E vắng có phép, A vắng không phép) rồi chạy lại.`,
    );
  }
  if (entries.length > 0) await confirmStatusMaps(batch.id, entries, actorId);
  return entries;
}

async function mustBe(batchId: string, status: ImportBatchStatus): Promise<ImportBatch> {
  const batch = await (
    await getDataSource()
  )
    .getRepository(ImportBatch)
    .findOneByOrFail({ id: batchId });
  if (batch.status !== status) {
    throw new ReplayError(
      `Đợt nhập ${batchId} ở trạng thái ${batch.status}${batch.errorMessage ? `: ${batch.errorMessage}` : ''}.\n${await describeErrors(batchId)}`,
    );
  }
  return batch;
}

/** 10 dòng lỗi đầu của lô (in ra terminal). */
async function describeErrors(batchId: string): Promise<string> {
  const rows = await (await getDataSource()).getRepository(ImportErrorRow).find({
    where: { importBatchId: batchId },
    order: { sourceFileName: 'ASC', sourceRowNumber: 'ASC' },
    take: 10,
  });
  return rows
    .map(
      (r) =>
        `  ${r.sourceFileName ?? ''} dòng ${r.sourceRowNumber}: ${r.errorReason}${r.errorDetail ? ` — ${r.errorDetail}` : ''}`,
    )
    .join('\n');
}

async function finishWeek(
  termId: string,
  week: number,
  asOf: Date,
  runId: string,
  batches: readonly ReplayBatchResult[],
  actorId: string,
): Promise<void> {
  await (
    await getDataSource()
  ).transaction(async (em) => {
    await em.update(Term, { termId }, { replayWeek: week });
    await writeAuditLog(
      {
        actorId,
        action: 'REPLAY_WEEK_RUN',
        targetType: 'Term',
        targetId: termId,
        detail: {
          week,
          asOf: asOf.toISOString(),
          evaluationRunId: runId,
          batchIds: batches.flatMap((b) => (b.batchId ? [b.batchId] : [])),
          unchangedBatches: batches.filter((b) => b.unchanged).length,
        },
      },
      em,
    );
  });
}

/** Kiểm tra lỗi nghiệp vụ trả từ service khác (VD học kỳ đã chốt) để in gọn. */
export function replayErrorMessage(error: unknown): string | null {
  if (error instanceof ReplayError || error instanceof AppError) return error.message;
  return null;
}
