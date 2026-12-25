import ExcelJS from 'exceljs';
import { readFileSync } from 'node:fs';
import { type DataSource, In, IsNull, Not } from 'typeorm';
import { expect } from 'vitest';
import { getDataSource } from '@/db/data-source';
import { AttendanceSymbol } from '@/db/entities/attendance-symbol.entity';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { ImportBatchStatus } from '@/db/enums';
import { MemoryStorage, setStorage } from '@/lib/storage';
import { resolveStatusMaps } from '@/modules/data-import/replay/status-map';
import {
  confirmStatusMaps,
  listBatchStatusMaps,
} from '@/modules/data-import/services/attendance-status-map.service';
import {
  confirmImportBatch,
  createImportBatch,
  type ImportFileInput,
} from '@/modules/data-import/services/import-batch.service';
import {
  loadImportBatch,
  validateImportBatch,
} from '@/modules/data-import/services/import-processor.service';

/** Test không cần Redis/MinIO: không đưa job vào hàng đợi, lưu file trong bộ nhớ. */
export const noEnqueue = () => Promise.resolve();
export const IMPORT_ACTOR = 'ADMIN';

export function useMemoryStorage(): MemoryStorage {
  const storage = new MemoryStorage();
  setStorage(storage);
  return storage;
}

/**
 * Danh sách 20 sinh viên (1 lớp) đổi sang mã `TST…` — test không đụng dữ liệu thật trong DB:
 * KTPM2411 → TSTK2411 (cả mssv, lớp, email).
 */
export function testStudentsCsv(): string {
  return readFileSync('tests/fixtures/lop-hoc/sinh-vien.csv', 'utf8')
    .replace(/KTPM2411/g, 'TSTK2411')
    .replace(/ktpm2411/g, 'tstk2411');
}

/** Lớp thử: TSTK2411 (20 sinh viên, CVHT A) và TSTH2411 (CVHT B, chưa có sinh viên). */
export const TEST_CLASSES = ['TSTK2411', 'TSTH2411'] as const;

export async function csvToXlsx(csv: string): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Sinh viên');
  for (const line of csv.replace(/^﻿/, '').trim().split(/\r?\n/)) sheet.addRow(line.split(','));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/** Tải lên + kiểm tra (bước 1). Trả về lô sau khi kiểm tra. */
export async function uploadAndValidate(
  ds: DataSource,
  fileName: string,
  content: string | Buffer,
  dataType = 'STUDENT',
  termId: string | null = null,
): Promise<ImportBatch> {
  const data = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
  const { batchId } = await createImportBatch(
    { dataType, termId, parentBatchId: null, fileName, data },
    IMPORT_ACTOR,
    noEnqueue,
  );
  await validateImportBatch(batchId);
  return ds.getRepository(ImportBatch).findOneByOrFail({ id: batchId });
}

/** Tải lên + kiểm tra 1 đợt nhập bộ dữ liệu chuẩn (nhiều file, 1 hoặc nhiều lớp học phần). */
export async function stageDataset(
  ds: DataSource,
  termId: string,
  files: ImportFileInput[],
): Promise<ImportBatch> {
  const { batchId } = await createImportBatch(
    { dataType: 'COURSE_DATASET', termId, parentBatchId: null, files },
    IMPORT_ACTOR,
    noEnqueue,
  );
  await validateImportBatch(batchId);
  return ds.getRepository(ImportBatch).findOneByOrFail({ id: batchId });
}

/** Xác nhận các ký hiệu điểm danh đoán được của đợt nhập (P, L, E, A). */
export async function confirmGuessedMarks(batch: ImportBatch): Promise<void> {
  const { entries } = resolveStatusMaps(await listBatchStatusMaps(batch), []);
  if (entries.length === 0) return;
  const symbols = (await getDataSource()).getRepository(AttendanceSymbol);
  const known = (await symbols.find({ select: { id: true } })).map((s) => s.id);
  await confirmStatusMaps(batch.id, entries, IMPORT_ACTOR);
  // Bảng ký hiệu chung của trường không thuộc học kỳ nào → trả lại như trước, test sau vẫn hỏi ký hiệu.
  await symbols.delete(known.length > 0 ? { id: Not(In(known)) } : { id: Not(IsNull()) });
}

/** Nạp trọn 1 đợt bộ dữ liệu chuẩn: kiểm tra (0 dòng lỗi) → xác nhận ký hiệu → nạp. */
export async function loadDataset(
  ds: DataSource,
  termId: string,
  files: ImportFileInput[],
): Promise<ImportBatch> {
  const staged = await stageDataset(ds, termId, files);
  expect(staged.errorMessage).toBeNull();
  expect(staged.errorRows).toBe(0);
  await confirmGuessedMarks(staged);
  const loaded = await confirmAndLoad(ds, staged.id);
  expect(loaded.errorMessage).toBeNull();
  expect(loaded.status).toBe(ImportBatchStatus.RECONCILED);
  return loaded;
}

/** Xác nhận + nạp (bước 2). */
export async function confirmAndLoad(ds: DataSource, batchId: string): Promise<ImportBatch> {
  await confirmImportBatch(batchId, IMPORT_ACTOR, noEnqueue);
  await loadImportBatch(batchId, { retried: false, afterReconciled: noEnqueue });
  return ds.getRepository(ImportBatch).findOneByOrFail({ id: batchId });
}

/** Dọn lô nhập của test (tên file bắt đầu bằng `tst-`) cùng dữ liệu nguồn và Enrollment lô tạo. */
export async function cleanupImportBatches(ds: DataSource): Promise<void> {
  await ds.query(`DELETE FROM attendance_symbols WHERE description LIKE '%(TST)%'`);
  await ds.query(`DELETE FROM update_notifications WHERE term_id LIKE 'TST%'`);
  // Cảnh báo của sinh viên thử (Phase 5) trước, vì trỏ tới sinh viên / lần chạy / RiskScore.
  const tstAlerts = `SELECT alert_id FROM alerts WHERE student_id LIKE 'TST%'`;
  await ds.query(`DELETE FROM notifications WHERE alert_id IN (${tstAlerts})`);
  await ds.query(`DELETE FROM interventions WHERE alert_id IN (${tstAlerts})`);
  await ds.query(`DELETE FROM alert_state_history WHERE alert_id IN (${tstAlerts})`);
  await ds.query(`UPDATE rule_triggers SET alert_id = NULL WHERE alert_id IN (${tstAlerts})`);
  await ds.query(
    `DELETE FROM audit_logs WHERE target_type = 'Alert' AND target_id IN (SELECT alert_id::text FROM alerts WHERE student_id LIKE 'TST%')`,
  );
  await ds.query(`DELETE FROM alerts WHERE student_id LIKE 'TST%'`);
  const tstBatches = `SELECT id FROM import_batches WHERE file_name LIKE 'tst-%'`;
  // Lần chạy đánh giá trên học kỳ thử hoặc do lô thử kích hoạt, cùng kết quả của chúng.
  const tstRuns = `SELECT id FROM evaluation_runs WHERE term_id LIKE 'TST%' OR import_batch_id IN (${tstBatches})`;
  await ds.query(`DELETE FROM rule_triggers WHERE evaluation_run_id IN (${tstRuns})`);
  await ds.query(`DELETE FROM risk_score_logs WHERE evaluation_run_id IN (${tstRuns})`);
  await ds.query(`DELETE FROM evaluation_runs WHERE id IN (${tstRuns})`);
  // Bảng con trước bảng cha; ghép ký hiệu điểm danh thuộc học kỳ thử.
  for (const table of [
    'content_audiences',
    'session_attendances',
    'lms_due_overrides',
    'lms_grades',
    'resource_views',
    'daily_activities',
    'section_group_members',
    'class_sessions',
    'learning_resources',
    'section_groups',
    'section_source_coverages',
  ]) {
    await ds.query(`DELETE FROM ${table} WHERE import_batch_id IN (${tstBatches})`);
  }
  await ds.query(`DELETE FROM attendance_status_maps WHERE term_id LIKE 'TST%'`);
  for (const table of ['lms_quiz_attempts', 'lms_assignment_submissions', 'lms_activities']) {
    await ds.query(`DELETE FROM ${table} WHERE import_batch_id IN (${tstBatches})`);
  }
  await ds.query(`DELETE FROM enrollments WHERE first_seen_batch_id IN (${tstBatches})`);
  await ds.query(
    `DELETE FROM audit_logs WHERE target_type = 'ImportBatch'
       AND target_id IN (SELECT id::text FROM import_batches WHERE file_name LIKE 'tst-%')`,
  );
  await ds.query(`UPDATE import_batches SET parent_batch_id = NULL WHERE file_name LIKE 'tst-%'`);
  await ds.query(`DELETE FROM import_batches WHERE file_name LIKE 'tst-%'`);
}
