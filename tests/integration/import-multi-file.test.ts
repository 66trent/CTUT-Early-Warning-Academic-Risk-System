import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type DataSource } from 'typeorm';
import { closeDataSource, getDataSource } from '@/db/data-source';
import { AdministrativeClass } from '@/db/entities/administrative-class.entity';
import { ImportBatchFile } from '@/db/entities/import-batch-file.entity';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { SessionAttendance } from '@/db/entities/session-attendance.entity';
import { Term } from '@/db/entities/term.entity';
import { ImportBatchStatus } from '@/db/enums';
import { firstPage } from '@/lib/list-params';
import { buildErrorCsv } from '@/modules/data-import/services/error-file.service';
import {
  addImportFile,
  beginImportUpload,
  createImportBatch,
  discardImportBatch,
  expireStagedBatches,
  finishImportUpload,
  rollbackImportBatch,
} from '@/modules/data-import/services/import-batch.service';
import { validateImportBatch } from '@/modules/data-import/services/import-processor.service';
import {
  getImportBatchDetail,
  listErrorRows,
  listImportBatches,
} from '@/modules/data-import/services/import-query.service';
import { getDataFreshness } from '@/modules/admin/services/overview.service';
import { cleanupDemo, DEMO, filesOf, SECTIONS, vn } from '../helpers/demo-setup';
import {
  confirmAndLoad,
  confirmGuessedMarks,
  IMPORT_ACTOR,
  noEnqueue,
  stageDataset,
  TEST_CLASSES,
  testStudentsCsv,
  uploadAndValidate,
  useMemoryStorage,
} from '../helpers/import-helpers';

/** Nạp nhiều file 1 lần (Phase 8f, docs/rules/12): 1 lô, xem trước từng file, trùng xuyên file. */
let ds: DataSource;
const HK1: string = DEMO.hk1;
const meta = { dataType: 'STUDENT', termId: null, parentBatchId: null };

/** Danh sách 20 sinh viên chia thành nhiều file, mỗi file 5 em (thêm ghi chú để khác nội dung). */
function studentChunks(): string[][] {
  const [header = '', ...rows] = testStudentsCsv()
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/);
  return [0, 5, 10, 15].map((i) => [header, ...rows.slice(i, i + 5)]);
}

const toFile = (name: string, lines: string[]) => ({
  fileName: name,
  data: Buffer.from(lines.join('\n'), 'utf8'),
});

/** DTO trả cho Client Component phải là object thuần (docs/rules/01). */
function expectPlain(value: unknown) {
  expect(JSON.parse(JSON.stringify(value))).toEqual(value);
  expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
}

async function batchOf(batchId: string) {
  return ds.getRepository(ImportBatch).findOneByOrFail({ id: batchId });
}

beforeAll(async () => {
  ds = await getDataSource();
  useMemoryStorage();
  await cleanupDemo(ds);
  await ds.getRepository(AdministrativeClass).insert(
    TEST_CLASSES.map((classId) => ({
      classId,
      className: `Lớp thử ${classId}`,
      departmentId: 'K.CNTT',
      cohortYear: '2024',
      advisorId: null,
    })),
  );
  await ds.getRepository(Term).insert({
    termId: HK1,
    termName: `Học kỳ thử ${HK1}`,
    academicYear: '2025-2026',
    startDate: vn('2025-08-18'),
    endDate: vn('2025-12-28', '23:59:59'),
    isCurrent: false,
  });
  const students = await uploadAndValidate(ds, 'tst-01_sinh_vien.csv', testStudentsCsv());
  await confirmAndLoad(ds, students.id);
});

afterAll(async () => {
  await cleanupDemo(ds);
  await closeDataSource();
});

describe('Nhập 3 lớp học phần 1 lần → 1 đợt', () => {
  let batchId = '';
  const files = Object.values(SECTIONS).flatMap(filesOf);

  it('xem trước: bảng từng file có học phần và số dòng, thẻ học phần gộp cả đợt', async () => {
    const staged = await stageDataset(ds, HK1, files);
    batchId = staged.id;
    expect(staged).toMatchObject({ status: ImportBatchStatus.STAGED, errorRows: 0 });
    expect(staged.totalRows).toBe(staged.successRows);

    const detail = await getImportBatchDetail(batchId);
    expect(detail?.fileCount).toBe(files.length);
    expect(detail?.courses).toHaveLength(3);
    const marks = (detail?.files ?? []).filter((f) => f.fileName.includes('diem-danh-buoi'));
    // 20 sinh viên × 8 buổi đã điểm danh.
    expect(marks.map((f) => [f.totalRows, f.successRows, f.errorRows])).toEqual([
      [160, 160, 0],
      [160, 160, 0],
      [160, 160, 0],
    ]);
    expectPlain(detail?.files[0]);
  });

  it('xác nhận: nhập cả đợt 1 lần; hoàn tác cả đợt', async () => {
    await confirmGuessedMarks(await batchOf(batchId));
    expect((await confirmAndLoad(ds, batchId)).status).toBe(ImportBatchStatus.RECONCILED);
    const marks = () => ds.getRepository(SessionAttendance).countBy({ importBatchId: batchId });
    expect(await marks()).toBe(480);
    await rollbackImportBatch(batchId, IMPORT_ACTOR, noEnqueue);
    expect((await batchOf(batchId)).status).toBe(ImportBatchStatus.ROLLED_BACK);
    expect(await marks()).toBe(0);
  });
});

describe('Dòng lỗi và trùng xuyên file', () => {
  it('trùng dòng của file trước → DUPLICATE ghi tên file; file lỗi tải về có cột ten_file', async () => {
    const [first] = studentChunks();
    const lines = first ?? [];
    const copy = [
      lines[0] ?? '',
      lines[1] ?? '',
      'TSTK2411999,Lê Văn Thử,thu.tstk2411999@student.ctuet.edu.vn,TSTKHONGCO,ACTIVE',
    ];
    const { batchId } = await createImportBatch(
      {
        ...meta,
        files: [toFile('tst-a.csv', lines), toFile('tst-b.csv', copy)],
      },
      IMPORT_ACTOR,
      noEnqueue,
    );
    await validateImportBatch(batchId);
    const errors = await listErrorRows(batchId, firstPage({ size: 50 }));
    expect(errors.items.map((e) => [e.sourceFileName, e.sourceRowNumber, e.errorReason])).toEqual([
      ['tst-b.csv', 2, 'DUPLICATE'],
      ['tst-b.csv', 3, 'CLASS_NOT_FOUND'],
    ]);
    expect(errors.items[0]?.errorDetail).toBe('Trùng với dòng 2 của file tst-a.csv.');
    const csv = await buildErrorCsv(batchId);
    expect(csv.split('\r\n')[0]).toMatch(/^﻿dong,ly_do,ma_loi,ten_file,mssv,/);
    expect(csv).toContain(',tst-b.csv,');
    await discardImportBatch(batchId, IMPORT_ACTOR);
  });

  it('1 file thiếu cột → từ chối cả lô, lời nhắn có tên file', async () => {
    const [first] = studentChunks();
    const { batchId } = await createImportBatch(
      {
        ...meta,
        files: [toFile('tst-ok.csv', first ?? []), toFile('tst-sai.csv', ['mssv,ten', 'X,Y'])],
      },
      IMPORT_ACTOR,
      noEnqueue,
    );
    await validateImportBatch(batchId);
    const batch = await batchOf(batchId);
    expect(batch.status).toBe(ImportBatchStatus.REJECTED);
    expect(batch.errorMessage).toMatch(/^tst-sai\.csv: File thiếu cột bắt buộc/);
  });
});

describe('Tải lên từng file (lô UPLOADING)', () => {
  it('chặn file trùng nội dung / trùng tên trong lô và file đã nằm trong lô khác', async () => {
    const [a, b] = studentChunks();
    const { batchId } = await beginImportUpload(meta, toFile('tst-u1.csv', a ?? []), IMPORT_ACTOR);
    await expect(
      addImportFile(batchId, toFile('tst-u2.csv', a ?? []), IMPORT_ACTOR),
    ).rejects.toMatchObject({ code: 'DUPLICATE_FILE' });
    await expect(
      addImportFile(batchId, toFile('tst-u1.csv', b ?? []), IMPORT_ACTOR),
    ).rejects.toMatchObject({ code: 'DUPLICATE_FILE' });
    // Người khác không thêm được file vào lô của mình.
    await expect(
      addImportFile(batchId, toFile('tst-u3.csv', b ?? []), 'OTHER'),
    ).rejects.toMatchObject({ code: 'INVALID_STATUS' });
    await addImportFile(batchId, toFile('tst-u3.csv', b ?? []), IMPORT_ACTOR);
    await finishImportUpload(batchId, IMPORT_ACTOR, noEnqueue);
    expect((await batchOf(batchId)).status).toBe(ImportBatchStatus.VALIDATING);
    expect(await ds.getRepository(ImportBatchFile).countBy({ importBatchId: batchId })).toBe(2);
    // File a đã nằm trong lô còn hiệu lực → lô mới bị từ chối ngay khi tải lên.
    await expect(
      createImportBatch(
        { ...meta, fileName: 'tst-lai.csv', data: toFile('', a ?? []).data },
        IMPORT_ACTOR,
        noEnqueue,
      ),
    ).rejects.toMatchObject({ code: 'DUPLICATE_FILE' });
    await validateImportBatch(batchId);
    await discardImportBatch(batchId, IMPORT_ACTOR);
  });

  it('tối đa 50 file / lô; lô tải lên dở quá 1 ngày tự hủy', async () => {
    const files = Array.from({ length: 51 }, (_, i) => toFile(`tst-${i}.csv`, ['mssv']));
    await expect(
      createImportBatch({ ...meta, files }, IMPORT_ACTOR, noEnqueue),
    ).rejects.toMatchObject({ code: 'TOO_MANY_FILES' });
    const [a] = studentChunks();
    const { batchId } = await beginImportUpload(meta, toFile('tst-do.csv', a ?? []), IMPORT_ACTOR);
    await expireStagedBatches(new Date(Date.now() + 2 * 24 * 3600 * 1000));
    expect((await batchOf(batchId)).status).toBe(ImportBatchStatus.DISCARDED);
  });
});

describe('Lịch sử nạp lọc theo học phần / khoa; độ mới theo học phần', () => {
  it('lọc học phần nhận diện trong file và khoa của lớp sinh hoạt', async () => {
    const staged = await stageDataset(ds, HK1, filesOf(SECTIONS.csdl));
    const courseId = staged.summary?.courses?.[0]?.courseId ?? '';
    expect(courseId).toMatch(/^TST/);
    const byCourse = await listImportBatches({ courseId });
    expect(byCourse.items.map((b) => b.id)).toContain(staged.id);
    expect(byCourse.items.every((b) => b.dataType === 'COURSE_DATASET')).toBe(true);
    const byDept = await listImportBatches({ departmentId: 'K.CNTT', dataType: 'COURSE_DATASET' });
    expect(byDept.items.map((b) => b.id)).toContain(staged.id);
    const otherDept = await listImportBatches({ departmentId: 'K.KTCK' });
    expect(otherDept.items.map((b) => b.id)).not.toContain(staged.id);
    expectPlain(byCourse.items[0]);

    await confirmGuessedMarks(staged);
    await confirmAndLoad(ds, staged.id);
    const freshness = await getDataFreshness({ termId: HK1 });
    const row = freshness.courses.find((c) => c.courseId === courseId);
    expect(row?.sources.ATTENDANCE.latest).not.toBeNull();
    expect(row?.sources.ENGAGEMENT.latest).not.toBeNull();
    expect(row?.needsAttention).toBe(false);
  });
});
