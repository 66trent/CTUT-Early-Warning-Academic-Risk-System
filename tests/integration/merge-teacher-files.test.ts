import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type DataSource } from 'typeorm';
import { closeDataSource, getDataSource } from '@/db/data-source';
import { AdministrativeClass } from '@/db/entities/administrative-class.entity';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { Term } from '@/db/entities/term.entity';
import { ImportBatchStatus } from '@/db/enums';
import { firstPage } from '@/lib/list-params';
import { confirmStatusMaps } from '@/modules/data-import/services/attendance-status-map.service';
import { createImportBatch } from '@/modules/data-import/services/import-batch.service';
import { validateImportBatch } from '@/modules/data-import/services/import-processor.service';
import { listErrorRows } from '@/modules/data-import/services/import-query.service';
import { DATASET_FILE_KEYS, toCsv } from '@/modules/data-import/teacher-files/dataset-files';
import { mergeTeacherFiles, type MergeResult } from '@/modules/data-import/teacher-files/merge';
import { readTeacherFiles } from '@/modules/data-import/teacher-files/read-files';
import { cleanupDemo, vn } from '../helpers/demo-setup';
import {
  confirmAndLoad,
  IMPORT_ACTOR,
  noEnqueue,
  uploadAndValidate,
  useMemoryStorage,
} from '../helpers/import-helpers';

/**
 * Lệnh ghép 4 file (Phase 15) → nạp bằng loại `COURSE_DATASET` (Phase 14): bộ dữ liệu ghép từ khóa
 * diễn tập (`tests/fixtures/ghep-4-file`) phải qua bước kiểm tra không lỗi và nạp đủ. Mã đổi sang
 * tiền tố thử: MSSV NCKH25xxx → TSTN25xxx, lớp học phần TSTNCKH01, học kỳ TSTHK1_25.
 */
let ds: DataSource;
const TERM = 'TSTHK1_25';
const SECTION = 'TSTNCKH01';
const CLASS = 'TSTN2511';
const DIR = 'tests/fixtures/ghep-4-file';
let merged: MergeResult;

const toTest = (text: string) => text.replace(/NCKH25(\d{3})/g, 'TSTN25$1');

function studentsCsv(): string {
  const ids = merged.tables['ghi-danh'].map((r) => toTest(r.mssv ?? ''));
  const lines = ids.map(
    (id) => `${id},Sinh viên thử ${id},${id.toLowerCase()}@student.ctuet.edu.vn,${CLASS},ACTIVE`,
  );
  return ['mssv,ho_ten,email,ma_lop_sinh_hoat,trang_thai_hoc_vu', ...lines].join('\n');
}

async function countBy(table: string, batchId: string): Promise<number> {
  const [row] = await ds.query<{ n: string }[]>(
    `SELECT COUNT(*) AS n FROM ${table} WHERE import_batch_id = $1`,
    [batchId],
  );
  return Number(row?.n ?? 0);
}

beforeAll(async () => {
  ds = await getDataSource();
  useMemoryStorage();
  await cleanupDemo(ds);
  const { input } = await readTeacherFiles(DIR, {
    backup: `${DIR}/sao-luu.mbz`,
    attendance: `${DIR}/diem-danh-day-du.xlsx`,
    gradebook: `${DIR}/so-diem.xlsx`,
    logs: `${DIR}/nhat-ky.xlsx`,
  });
  merged = mergeTeacherFiles(input, { sectionCode: SECTION, termCode: TERM });
  await ds.getRepository(AdministrativeClass).insert({
    classId: CLASS,
    className: `Lớp thử ${CLASS}`,
    departmentId: 'K.CNTT',
    cohortYear: '2025',
    advisorId: null,
  });
  await ds.getRepository(Term).insert({
    termId: TERM,
    termName: `Học kỳ thử ${TERM}`,
    academicYear: '2025-2026',
    startDate: vn('2025-08-25'),
    endDate: vn('2026-01-15', '23:59:59'),
    isCurrent: false,
  });
  const students = await uploadAndValidate(ds, 'tst-ghep-sinh-vien.csv', studentsCsv());
  await confirmAndLoad(ds, students.id);
}, 180_000);

afterAll(async () => {
  await cleanupDemo(ds);
  await closeDataSource();
});

describe('Bộ dữ liệu ghép từ 4 file nạp được bằng COURSE_DATASET', () => {
  it('kiểm tra: 0 dòng lỗi; xác nhận ký hiệu P/L/E/A; nạp đủ 14 bảng', async () => {
    const files = DATASET_FILE_KEYS.map((key) => ({
      fileName: `tst-${SECTION}_${key}.csv`,
      data: Buffer.from(toTest(toCsv(key, merged.tables[key])), 'utf8'),
    }));
    const { batchId } = await createImportBatch(
      { dataType: 'COURSE_DATASET', termId: TERM, parentBatchId: null, files },
      IMPORT_ACTOR,
      noEnqueue,
    );
    await validateImportBatch(batchId);
    const errors = await listErrorRows(batchId, firstPage({ size: 5 }));
    expect(
      errors.items.map((e) => `${e.sourceFileName}: ${e.errorReason} ${e.errorDetail}`),
    ).toEqual([]);
    const staged = await ds.getRepository(ImportBatch).findOneByOrFail({ id: batchId });
    expect(staged.status).toBe(ImportBatchStatus.STAGED);
    const marks = (['P', 'L', 'E', 'A'] as const).map((mark) => ({
      sectionCode: SECTION,
      acronym: mark,
      mark,
    }));
    await confirmStatusMaps(batchId, marks, IMPORT_ACTOR);
    const loaded = await confirmAndLoad(ds, batchId);
    expect(loaded).toMatchObject({ status: ImportBatchStatus.RECONCILED, errorRows: 0 });
    expect({
      sessions: await countBy('class_sessions', batchId),
      attendance: await countBy('session_attendances', batchId),
      activities: await countBy('lms_activities', batchId),
      audiences: await countBy('content_audiences', batchId),
      attempts: await countBy('lms_quiz_attempts', batchId),
      submissions: await countBy('lms_assignment_submissions', batchId),
      grades: await countBy('lms_grades', batchId),
      resources: await countBy('learning_resources', batchId),
      views: await countBy('resource_views', batchId),
      days: await countBy('daily_activities', batchId),
    }).toEqual({
      sessions: 17,
      attendance: 997,
      activities: 17,
      audiences:
        merged.tables.bai.filter((r) => r.ap_dung).length +
        merged.tables['tai-lieu'].filter((r) => r.ap_dung).length,
      attempts: 98,
      submissions: merged.tables['nop-bai'].length,
      grades: merged.tables['diem-bai'].length,
      resources: merged.tables['tai-lieu'].length,
      views: merged.tables['mo-tai-lieu'].length,
      days: merged.tables['truy-cap-ngay'].length,
    });
  }, 180_000);
});
