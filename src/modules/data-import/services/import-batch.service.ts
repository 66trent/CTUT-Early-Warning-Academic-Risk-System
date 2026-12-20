import { createHash, randomUUID } from 'node:crypto';
import { type EntityManager, In, LessThan, MoreThan, IsNull, Not } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { Course } from '@/db/entities/course.entity';
import { ImportBatchFile } from '@/db/entities/import-batch-file.entity';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { ImportErrorRow } from '@/db/entities/import-error-row.entity';
import { Term } from '@/db/entities/term.entity';
import { ImportBatchStatus, ImportSource } from '@/db/enums';
import { writeAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { getStorage } from '@/lib/storage';
import { REPLAY_SYSTEM_USER_ID } from '@/lib/system-accounts';
import { requestAutoEvaluation } from '@/modules/rule-engine/services/evaluation-run.service';
import { FileRejectedError, IMPORT_LIMITS } from '../parsing/errors';
import { sniffImportFile } from '../parsing/file-sniff';
import { isDatasetDefinition } from '../types/definition';
import { matchDatasetPart } from '../types/dataset/dataset.import';
import { getImportDefinition } from '../types/registry';
import { type ImportEnqueuer, enqueueImportJob } from './import-queue';
import { readSummary, writeSummary } from './import-summary';

export const STAGED_TTL_DAYS = 7;
/** Lô tải lên dở (trình duyệt đóng giữa chừng) quá thời gian này → tự hủy. */
export const UPLOADING_TTL_HOURS = 24;
const LIVE_STATUSES = [
  ImportBatchStatus.UPLOADING,
  ImportBatchStatus.VALIDATING,
  ImportBatchStatus.STAGED,
  ImportBatchStatus.LOADED,
  ImportBatchStatus.RECONCILED,
];

export interface ImportFileInput {
  fileName: string;
  data: Buffer;
}

/** Thông tin chung của lô — mọi file trong lô cùng loại, cùng học kỳ (docs/rules/12). */
export interface ImportBatchMeta {
  dataType: string;
  termId: string | null;
  /** Học phần Admin chọn (tùy chọn) — dòng thuộc học phần khác → `COURSE_MISMATCH`. */
  courseId?: string | null;
  parentBatchId: string | null;
  /** Mặc định `FILE`; `MOODLE` = file do bộ đồng bộ Moodle sinh (Phase 10b). */
  source?: ImportSource;
}

/** Lô 1 file (`fileName` + `data`) hoặc nhiều file (`files`). */
export type CreateImportInput = ImportBatchMeta &
  ({ fileName: string; data: Buffer } | { files: ImportFileInput[] });

function safeObjectName(fileName: string): string {
  const base = fileName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_');
  return base.slice(-100) || 'file';
}

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

const tooManyFiles = () =>
  new AppError(
    'TOO_MANY_FILES',
    `Mỗi lần nhập tối đa ${IMPORT_LIMITS.maxFilesPerBatch} file. Hãy chia thành nhiều lần.`,
  );

/** Kiểm tra loại, học kỳ (chưa chốt; học kỳ chạy lại chỉ nhận lệnh chạy lại), học phần chọn. */
async function resolveMeta(meta: ImportBatchMeta, actorId: string) {
  const def = getImportDefinition(meta.dataType);
  if (!def) throw new AppError('INVALID_TYPE', 'Loại dữ liệu chưa được hỗ trợ.');
  const dataSource = await getDataSource();
  const termId = def.requiresTerm ? meta.termId : null;
  if (def.requiresTerm) {
    const term = termId ? await dataSource.getRepository(Term).findOneBy({ termId }) : null;
    if (!term) throw new AppError('TERM_REQUIRED', 'Chọn học kỳ cho dữ liệu này.');
    if (term.closedAt)
      throw new AppError('TERM_CLOSED', `${term.termName} đã chốt, không nhận thêm dữ liệu.`);
    if (term.isReplay && actorId !== REPLAY_SYSTEM_USER_ID) {
      throw new AppError(
        'TERM_REPLAY',
        `${term.termName} là học kỳ chạy lại — chỉ nhận dữ liệu qua lệnh chạy lại theo tuần (npm run chay-lai).`,
      );
    }
  }
  const courseId = def.requiresTerm ? (meta.courseId ?? null) : null;
  if (courseId && !(await dataSource.getRepository(Course).existsBy({ courseId }))) {
    throw new AppError('COURSE_NOT_FOUND', `Chưa có học phần ${courseId} trong hệ thống.`);
  }
  return { termId, courseId };
}

/** Kiểm tra file (đuôi + nội dung + dung lượng) và trả checksum. */
function checkFile(file: ImportFileInput): string {
  try {
    sniffImportFile(file.fileName, file.data);
  } catch (error) {
    if (error instanceof FileRejectedError) throw new AppError('FILE_REJECTED', error.message);
    throw error;
  }
  return sha256(file.data);
}

export const fileChecksum = sha256;

/**
 * Checksum lô do máy tạo (lô Moodle, lô của lệnh chạy lại theo tuần) gắn id lô: chỉ số UNIQUE "lô còn
 * hiệu lực cùng checksum" không được chặn lô có nội dung giống 1 lô cũ (dữ liệu quay lại trạng thái
 * cũ, tuần nghỉ không có dữ liệu mới) — chống trùng do bộ đồng bộ / lệnh chạy lại tự làm.
 */
function moodleBatchChecksum(batchId: string, checksums: readonly string[]): string {
  return sha256(Buffer.from(`moodle|${batchId}|${[...checksums].sort().join(',')}`, 'utf8'));
}

const isMachineBatch = (source: ImportSource | null | undefined, actorId: string) =>
  source === ImportSource.MOODLE || actorId === REPLAY_SYSTEM_USER_ID;

/**
 * Tên file → checksum của file MỚI NHẤT cùng tên trong 1 lô còn hiệu lực cùng loại, cùng học kỳ.
 * Bộ đồng bộ Moodle bỏ qua file trùng file mới nhất của chính khóa đó — KHÔNG so với mọi lô cũ:
 * sửa điểm danh A → P rồi lại → A sinh file giống hệt 1 file cũ mà vẫn phải nạp (Phase 10c).
 */
export async function findLatestFileChecksums(
  fileNames: readonly string[],
  dataType: string,
  termId: string | null,
): Promise<Map<string, string>> {
  if (fileNames.length === 0) return new Map();
  const rows = await (
    await getDataSource()
  )
    .createQueryBuilder(ImportBatchFile, 'f')
    .innerJoin(ImportBatch, 'b', 'b.id = f.import_batch_id')
    .select('DISTINCT ON (f.file_name) f.file_name', 'fileName')
    .addSelect('f.source_checksum', 'checksum')
    .where('f.file_name IN (:...fileNames)', { fileNames })
    .andWhere('b.data_type = :dataType', { dataType })
    .andWhere("COALESCE(b.term_id, '') = :termId", { termId: termId ?? '' })
    .andWhere('b.status IN (:...live)', { live: LIVE_STATUSES })
    .orderBy('f.file_name')
    .addOrderBy('b.created_at', 'DESC')
    .getRawMany<{ fileName: string; checksum: string }>();
  return new Map(rows.map((r) => [r.fileName, r.checksum]));
}

/** Chống nạp trùng TỪNG file: file đã nằm trong 1 lô còn hiệu lực cùng loại, cùng học kỳ. */
async function assertFileNotLoaded(
  em: EntityManager,
  checksum: string,
  batch: { dataType: string; termId: string | null },
  fileName: string,
): Promise<void> {
  const duplicate = await em
    .createQueryBuilder(ImportBatchFile, 'f')
    .innerJoin(ImportBatch, 'b', 'b.id = f.import_batch_id')
    .where('f.source_checksum = :checksum', { checksum })
    .andWhere('b.data_type = :dataType', { dataType: batch.dataType })
    .andWhere("COALESCE(b.term_id, '') = :termId", { termId: batch.termId ?? '' })
    .andWhere('b.status IN (:...live)', { live: LIVE_STATUSES })
    .getExists();
  if (duplicate) {
    throw new AppError(
      'DUPLICATE_FILE',
      `File ${fileName} đã được nhập trước đó. Nếu cần nhập lại, hãy hủy hoặc hoàn tác đợt nhập cũ.`,
    );
  }
}

/**
 * Có chống nạp trùng TỪNG file không. Không: lô Moodle (bộ đồng bộ tự so với file mới nhất của khóa —
 * 1 file giống lô cũ hơn vẫn phải nạp được), bộ dữ liệu chuẩn (chỉ ghi thêm / cập nhật, nạp lại 1 file
 * giống hệt không đổi gì; mỗi tuần chạy lại gửi lại `lop-hoc-phan.csv`, `nhom.csv` y nguyên).
 */
function checksEachFile(batch: { dataType: string; source?: ImportSource | null }): boolean {
  if (batch.source === ImportSource.MOODLE) return false;
  const def = getImportDefinition(batch.dataType);
  return !(def && isDatasetDefinition(def));
}

/** Bộ dữ liệu chuẩn: tên file phải là 1 file chuẩn (docs/rules/12) — báo ngay khi tải lên. */
function assertDatasetFileName(dataType: string, fileName: string): void {
  const def = getImportDefinition(dataType);
  if (!def || !isDatasetDefinition(def) || matchDatasetPart(fileName)) return;
  throw new AppError(
    'FILE_REJECTED',
    `File ${fileName} không phải file của bộ dữ liệu chuẩn. Tên file phải giống file mẫu (VD buoi-hoc.csv, có thể thêm mã lớp học phần phía trước).`,
  );
}

async function storeFile(batchId: string, order: number, file: ImportFileInput): Promise<string> {
  const year = new Date().getFullYear();
  const objectKey = `imports/${year}/${batchId}/${order}-${safeObjectName(file.fileName)}`;
  await getStorage().put(objectKey, file.data, 'application/octet-stream');
  return objectKey;
}

/**
 * Tải lên — bước 1: tạo lô `UPLOADING` với file đầu tiên (docs/rules/12). Lô nhiều file: trình
 * duyệt gửi tiếp từng file (`addImportFile`) rồi `finishImportUpload` (Server Action ≤ 21MB/lần).
 */
export async function beginImportUpload(
  meta: ImportBatchMeta,
  file: ImportFileInput,
  actorId: string,
): Promise<{ batchId: string }> {
  const { termId, courseId } = await resolveMeta(meta, actorId);
  const checksum = checkFile(file);
  const dataSource = await getDataSource();
  const scope = { dataType: meta.dataType, termId };
  assertDatasetFileName(meta.dataType, file.fileName);
  if (checksEachFile({ dataType: meta.dataType, source: meta.source })) {
    await assertFileNotLoaded(dataSource.manager, checksum, scope, file.fileName);
  }

  const id = randomUUID();
  const objectKey = await storeFile(id, 1, file);
  const fileName = file.fileName.slice(0, 255);
  await dataSource.transaction(async (em) => {
    await em.insert(ImportBatch, {
      id,
      dataType: meta.dataType,
      termId,
      courseId,
      source: meta.source ?? ImportSource.FILE,
      fileName,
      sourceChecksum: isMachineBatch(meta.source, actorId)
        ? moodleBatchChecksum(id, [checksum])
        : checksum,
      performedBy: actorId,
      status: ImportBatchStatus.UPLOADING,
      parentBatchId: meta.parentBatchId,
      originalFilePath: objectKey,
    });
    await em.insert(ImportBatchFile, {
      importBatchId: id,
      fileOrder: 1,
      fileName,
      sourceChecksum: checksum,
      originalFilePath: objectKey,
      sizeBytes: file.data.length,
    });
  });
  return { batchId: id };
}

/** Khóa lô đang tải lên của chính người gọi. */
async function lockUploading(
  em: EntityManager,
  batchId: string,
  actorId: string,
): Promise<ImportBatch> {
  const batch = await em.findOne(ImportBatch, {
    where: { id: batchId },
    lock: { mode: 'pessimistic_write' },
  });
  if (!batch) throw new AppError('BATCH_NOT_FOUND', 'Không tìm thấy đợt nhập.');
  if (batch.status !== ImportBatchStatus.UPLOADING || batch.performedBy !== actorId) {
    throw new AppError('INVALID_STATUS', 'Đợt nhập không còn nhận thêm file.');
  }
  return batch;
}

/** Tải lên — thêm 1 file vào lô `UPLOADING` (≤ 50 file, không trùng tên / nội dung trong lô). */
export async function addImportFile(
  batchId: string,
  file: ImportFileInput,
  actorId: string,
): Promise<void> {
  const checksum = checkFile(file);
  const name = file.fileName.slice(0, 255);
  const dataSource = await getDataSource();
  await dataSource.transaction(async (em) => {
    const batch = await lockUploading(em, batchId, actorId);
    const files = await em.find(ImportBatchFile, {
      select: { fileOrder: true, fileName: true, sourceChecksum: true },
      where: { importBatchId: batchId },
    });
    if (files.length >= IMPORT_LIMITS.maxFilesPerBatch) throw tooManyFiles();
    if (files.some((f) => f.fileName === name)) {
      throw new AppError('DUPLICATE_FILE', `Đã chọn 2 file cùng tên ${name}. Hãy đổi tên 1 file.`);
    }
    if (files.some((f) => f.sourceChecksum === checksum)) {
      throw new AppError(
        'DUPLICATE_FILE',
        `File ${name} trùng nội dung với 1 file khác trong lần nhập này.`,
      );
    }
    assertDatasetFileName(batch.dataType, name);
    if (checksEachFile(batch)) await assertFileNotLoaded(em, checksum, batch, name);
    const order = Math.max(0, ...files.map((f) => f.fileOrder)) + 1;
    await em.insert(ImportBatchFile, {
      importBatchId: batchId,
      fileOrder: order,
      fileName: name,
      sourceChecksum: checksum,
      originalFilePath: await storeFile(batchId, order, file),
      sizeBytes: file.data.length,
    });
  });
}

/** Tải lên — kết thúc: lô → `VALIDATING` + job kiểm tra. Nhiều file: checksum = băm các checksum. */
export async function finishImportUpload(
  batchId: string,
  actorId: string,
  enqueue: ImportEnqueuer = enqueueImportJob,
): Promise<void> {
  const dataSource = await getDataSource();
  await dataSource.transaction(async (em) => {
    const batch = await lockUploading(em, batchId, actorId);
    const files = await em.find(ImportBatchFile, {
      select: { fileName: true, sourceChecksum: true },
      where: { importBatchId: batchId },
      order: { fileOrder: 'ASC' },
    });
    const checksum = isMachineBatch(batch.source, batch.performedBy)
      ? moodleBatchChecksum(
          batchId,
          files.map((f) => f.sourceChecksum),
        )
      : files.length === 1
        ? batch.sourceChecksum
        : sha256(
            files
              .map((f) => f.sourceChecksum)
              .sort()
              .join(','),
          );
    await em.update(
      ImportBatch,
      { id: batchId },
      { status: ImportBatchStatus.VALIDATING, sourceChecksum: checksum },
    );
    await writeAuditLog(
      {
        actorId,
        action: 'IMPORT_CREATED',
        targetType: 'ImportBatch',
        targetId: batchId,
        detail: {
          dataType: batch.dataType,
          termId: batch.termId,
          fileName: batch.fileName,
          fileCount: files.length,
          ...(files.length > 1 ? { fileNames: files.map((f) => f.fileName) } : {}),
          parentBatchId: batch.parentBatchId,
        },
      },
      em,
    );
  });
  await enqueue('validate', batchId);
}

/**
 * Tạo lô trong 1 lần gọi (script, test): tải lên từng file → kết thúc. Lỗi cả file báo ngay; lỗi
 * ở file thứ 2 trở đi → hủy lô đang tải lên.
 */
export async function createImportBatch(
  input: CreateImportInput,
  actorId: string,
  enqueue: ImportEnqueuer = enqueueImportJob,
): Promise<{ batchId: string }> {
  const files = 'files' in input ? input.files : [{ fileName: input.fileName, data: input.data }];
  const [first, ...rest] = files;
  if (!first) throw new AppError('INVALID_INPUT', 'Chọn file cần nhập.');
  if (files.length > IMPORT_LIMITS.maxFilesPerBatch) throw tooManyFiles();
  const { batchId } = await beginImportUpload(input, first, actorId);
  try {
    for (const file of rest) await addImportFile(batchId, file, actorId);
    await finishImportUpload(batchId, actorId, enqueue);
  } catch (error) {
    await discardImportBatch(batchId, actorId).catch(() => undefined);
    throw error;
  }
  return { batchId };
}

async function findBatch(batchId: string): Promise<ImportBatch> {
  const batch = await (await getDataSource()).getRepository(ImportBatch).findOneBy({ id: batchId });
  if (!batch) throw new AppError('BATCH_NOT_FOUND', 'Không tìm thấy đợt nhập.');
  return batch;
}

/** Admin xác nhận nạp lô STAGED → job nạp (kiểm tra lại toàn bộ khi nạp). */
export async function confirmImportBatch(
  batchId: string,
  actorId: string,
  enqueue: ImportEnqueuer = enqueueImportJob,
): Promise<void> {
  const dataSource = await getDataSource();
  await dataSource.transaction(async (em) => {
    const batch = await em.findOne(ImportBatch, {
      where: { id: batchId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!batch) throw new AppError('BATCH_NOT_FOUND', 'Không tìm thấy đợt nhập.');
    const summary = readSummary(batch.summary);
    if (batch.status !== ImportBatchStatus.STAGED || summary.confirmedAt) {
      throw new AppError('INVALID_STATUS', 'Đợt nhập không còn ở trạng thái chờ xác nhận.');
    }
    const def = getImportDefinition(batch.dataType);
    const blocker = def && isDatasetDefinition(def) ? await def.confirmBlocker(batch, em) : null;
    if (blocker) throw new AppError('STATUS_MAP_UNCONFIRMED', blocker);
    await em.update(
      ImportBatch,
      { id: batchId },
      {
        summary: writeSummary({
          ...summary,
          confirmedAt: new Date().toISOString(),
          confirmedBy: actorId,
        }),
      },
    );
    await writeAuditLog(
      { actorId, action: 'IMPORT_CONFIRMED', targetType: 'ImportBatch', targetId: batchId },
      em,
    );
  });
  await enqueue('load', batchId);
}

/** Lô hủy được: đang tải lên, hoặc chờ xác nhận mà chưa xác nhận (chưa ghi dữ liệu nghiệp vụ). */
function isDiscardable(batch: Pick<ImportBatch, 'status' | 'summary'>): boolean {
  return (
    batch.status === ImportBatchStatus.UPLOADING ||
    (batch.status === ImportBatchStatus.STAGED && !readSummary(batch.summary).confirmedAt)
  );
}

/** Hủy lô đang tải lên / chờ xác nhận (chưa ghi dữ liệu nghiệp vụ nào). */
export async function discardImportBatch(
  batchId: string,
  actorId: string | null,
  expired = false,
): Promise<void> {
  const dataSource = await getDataSource();
  await dataSource.transaction(async (em) => {
    const batch = await em.findOne(ImportBatch, {
      where: { id: batchId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!batch) throw new AppError('BATCH_NOT_FOUND', 'Không tìm thấy đợt nhập.');
    if (!isDiscardable(batch)) {
      throw new AppError('INVALID_STATUS', 'Chỉ hủy được đợt nhập đang chờ xác nhận.');
    }
    await em.update(
      ImportBatch,
      { id: batchId },
      { status: ImportBatchStatus.DISCARDED, completedAt: new Date() },
    );
    await writeAuditLog(
      {
        actorId,
        action: expired ? 'IMPORT_EXPIRED' : 'IMPORT_DISCARDED',
        targetType: 'ImportBatch',
        targetId: batchId,
      },
      em,
    );
  });
}

/**
 * Tự hủy lô chờ xác nhận quá 7 ngày và lô tải lên dở quá 1 ngày (job hằng ngày). Trả số lô đã hủy.
 */
export async function expireStagedBatches(now = new Date()): Promise<number> {
  const stagedCutoff = new Date(now.getTime() - STAGED_TTL_DAYS * 24 * 3600 * 1000);
  const uploadingCutoff = new Date(now.getTime() - UPLOADING_TTL_HOURS * 3600 * 1000);
  const stale = await (await getDataSource()).getRepository(ImportBatch).find({
    select: { id: true, status: true, summary: true },
    where: [
      { status: ImportBatchStatus.STAGED, stagedAt: LessThan(stagedCutoff) },
      { status: ImportBatchStatus.UPLOADING, createdAt: LessThan(uploadingCutoff) },
    ],
    take: 500,
  });
  let expired = 0;
  for (const batch of stale) {
    if (!isDiscardable(batch)) continue;
    await discardImportBatch(batch.id, null, true);
    expired += 1;
  }
  return expired;
}

export type RollbackEligibility = { allowed: true } | { allowed: false; reason: string };

/**
 * Điều kiện hoàn tác lô (docs/rules/12). Người dùng bỏ điều kiện "chưa có EvaluationRun" (mỗi lô
 * nạp xong đều tự chạy đánh giá) — hoàn tác xong tự đánh giá lại.
 */
export async function getRollbackEligibility(batch: ImportBatch): Promise<RollbackEligibility> {
  if (batch.status !== ImportBatchStatus.LOADED && batch.status !== ImportBatchStatus.RECONCILED) {
    return { allowed: false, reason: 'Chỉ hoàn tác được đợt nhập đã nhập.' };
  }
  if (batch.source === ImportSource.MOODLE) {
    return {
      allowed: false,
      reason: 'Dữ liệu đồng bộ từ Moodle không hoàn tác được. Hãy sửa trên Moodle rồi đồng bộ lại.',
    };
  }
  if (batch.performedBy === REPLAY_SYSTEM_USER_ID) {
    return {
      allowed: false,
      reason:
        'Đợt nhập của lệnh chạy lại theo tuần không hoàn tác được — dùng lệnh làm lại từ đầu.',
    };
  }
  const summary = readSummary(batch.summary);
  if (summary.retried || summary.createdKeys === undefined) {
    return {
      allowed: false,
      reason: 'Đợt nhập đã phải nhập lại sau sự cố nên không xác định chắc dữ liệu đã tạo.',
    };
  }
  if ((summary.updated ?? 0) > 0) {
    return {
      allowed: false,
      reason: `Đợt nhập đã cập nhật ${summary.updated} dòng có sẵn, hoàn tác sẽ không trả lại giá trị cũ. Hãy nhập file đúng để sửa.`,
    };
  }
  const laterBatch = await (await getDataSource()).getRepository(ImportBatch).exists({
    where: {
      id: Not(batch.id),
      dataType: batch.dataType,
      termId: batch.termId ?? IsNull(),
      status: In([ImportBatchStatus.LOADED, ImportBatchStatus.RECONCILED]),
      loadedAt: MoreThan(batch.loadedAt ?? new Date(0)),
    },
  });
  if (laterBatch) {
    return {
      allowed: false,
      reason: 'Đã có đợt nhập cùng loại sau đợt này nên dữ liệu có thể đã bị ghi đè.',
    };
  }
  return { allowed: true };
}

/** Hoàn tác lô có điều kiện: xóa đúng bản ghi lô đã tạo, trong 1 transaction, có Audit Log. */
export async function rollbackImportBatch(
  batchId: string,
  actorId: string,
  /** Sau hoàn tác lô học tập: đánh giá lại học kỳ (docs/rules/12). */
  afterRollback: (batch: ImportBatch) => Promise<unknown> = requestAutoEvaluation,
): Promise<void> {
  const batch = await findBatch(batchId);
  const eligibility = await getRollbackEligibility(batch);
  if (!eligibility.allowed) throw new AppError('ROLLBACK_NOT_ALLOWED', eligibility.reason);
  const def = getImportDefinition(batch.dataType);
  if (!def) throw new AppError('INVALID_TYPE', 'Loại dữ liệu chưa được hỗ trợ.');
  const createdKeys = readSummary(batch.summary).createdKeys ?? [];

  const dataSource = await getDataSource();
  await dataSource.transaction(async (em) => {
    const locked = await em.findOne(ImportBatch, {
      where: { id: batchId },
      lock: { mode: 'pessimistic_write' },
    });
    if (
      !locked ||
      (locked.status !== ImportBatchStatus.LOADED && locked.status !== ImportBatchStatus.RECONCILED)
    ) {
      throw new AppError(
        'INVALID_STATUS',
        'Trạng thái đợt nhập đã thay đổi, vui lòng tải lại trang.',
      );
    }
    const blocked = await def.rollback(createdKeys, em, locked);
    if (blocked) throw new AppError('ROLLBACK_NOT_ALLOWED', blocked);
    await em.update(
      ImportBatch,
      { id: batchId },
      { status: ImportBatchStatus.ROLLED_BACK, completedAt: new Date() },
    );
    await writeAuditLog(
      {
        actorId,
        action: 'IMPORT_ROLLED_BACK',
        targetType: 'ImportBatch',
        targetId: batchId,
        detail: { removedRecords: createdKeys.length },
      },
      em,
    );
  });
  if (def.requiresTerm) await afterRollback(batch);
}

/** Lô đang chờ xác nhận nhưng đã có thao tác đang chạy → client tự làm mới. */
export function isBatchBusy(batch: Pick<ImportBatch, 'status' | 'summary'>): boolean {
  return (
    batch.status === ImportBatchStatus.UPLOADING ||
    batch.status === ImportBatchStatus.VALIDATING ||
    (batch.status === ImportBatchStatus.STAGED && Boolean(readSummary(batch.summary).confirmedAt))
  );
}

export async function countErrorRows(batchId: string): Promise<number> {
  return (await getDataSource()).getRepository(ImportErrorRow).countBy({ importBatchId: batchId });
}
