import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type DataSource } from 'typeorm';
import { closeDataSource, getDataSource } from '@/db/data-source';
import { AdministrativeClass } from '@/db/entities/administrative-class.entity';
import { DailyActivity } from '@/db/entities/daily-activity.entity';
import { Enrollment } from '@/db/entities/enrollment.entity';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { Term } from '@/db/entities/term.entity';
import { ImportBatchStatus } from '@/db/enums';
import { firstPage } from '@/lib/list-params';
import { confirmStatusMaps } from '@/modules/data-import/services/attendance-status-map.service';
import {
  confirmImportBatch,
  createImportBatch,
  discardImportBatch,
  rollbackImportBatch,
} from '@/modules/data-import/services/import-batch.service';
import {
  loadImportBatch,
  validateImportBatch,
} from '@/modules/data-import/services/import-processor.service';
import {
  getImportBatchDetail,
  listErrorRows,
} from '@/modules/data-import/services/import-query.service';
import { cleanupDemo, vn } from '../helpers/demo-setup';
import {
  confirmAndLoad,
  demoStudentsCsv,
  IMPORT_ACTOR,
  noEnqueue,
  TEST_CLASSES,
  uploadAndValidate,
  useMemoryStorage,
} from '../helpers/import-helpers';

/**
 * Bộ dữ liệu chuẩn bản 3 (Phase 14, docs/rules/10, 12): nạp đủ 14 file mẫu; lớp chia 2 nhóm —
 * buổi / bài của nhóm này không áp cho nhóm kia; ký hiệu điểm danh phải được Admin xác nhận.
 */
let ds: DataSource;
const TERM = 'TSTHK2_27';
const SECTION = 'TST010240802';
const COURSE = 'TST0102408';
const TEMPLATE_DIR = 'public/templates/bo-du-lieu-chuan';
const meta = { dataType: 'COURSE_DATASET', termId: TERM, parentBatchId: null };

/** File mẫu đổi sang mã thử: KTPM2411 → TSTK2411 (sinh viên demo v2), mã lớp học phần → TST…. */
function templateFiles(extra: Record<string, string[]> = {}) {
  return readdirSync(TEMPLATE_DIR)
    .filter((f) => f.endsWith('.csv'))
    .map((name) => {
      const key = name.replace(/\.csv$/, '');
      const text = readFileSync(`${TEMPLATE_DIR}/${name}`, 'utf8')
        .replace(/KTPM2411/g, 'TSTK2411')
        .replace(/010100(\d{6})/g, 'TST010$1')
        .replace(/\r?\n$/, '');
      const lines = [text, ...(extra[key] ?? [])];
      return { fileName: `tst-${name}`, data: Buffer.from(lines.join('\r\n'), 'utf8') };
    });
}

const countDataLines = (files: { data: Buffer }[]) =>
  files.reduce((n, f) => n + f.data.toString('utf8').trim().split(/\r?\n/).length - 1, 0);

async function batchOf(batchId: string) {
  return ds.getRepository(ImportBatch).findOneByOrFail({ id: batchId });
}

async function countBy(table: string, batchId: string): Promise<number> {
  const [row] = await ds.query<{ n: string }[]>(
    `SELECT COUNT(*) AS n FROM ${table} WHERE import_batch_id = $1`,
    [batchId],
  );
  return Number(row?.n ?? 0);
}

/**
 * Mẫu số của từng em: buổi cả lớp + buổi của nhóm em; bài cả lớp + bài áp cho nhóm em hoặc chính
 * em (docs/rules/10 `ContentAudience`). Phase 17 dùng cùng cách tính ở phần nạp dữ kiện của luật.
 */
async function applicableKeys(studentId: string) {
  const sessions = await ds.query<{ key: string }[]>(
    `SELECT s.session_key AS key FROM class_sessions s
       JOIN enrollments e ON e.student_id = $1 AND e.term_id = s.term_id AND e.course_id = s.course_id
      WHERE s.section_code = $2
        AND (s.group_id IS NULL OR s.group_id IN
             (SELECT m.group_id FROM section_group_members m WHERE m.enrollment_id = e.enrollment_id))
      ORDER BY 1`,
    [studentId, SECTION],
  );
  const activities = await ds.query<{ key: string }[]>(
    `SELECT a.activity_key AS key FROM lms_activities a
       JOIN enrollments e ON e.student_id = $1 AND e.term_id = a.term_id AND e.course_id = a.course_id
      WHERE NOT EXISTS (SELECT 1 FROM content_audiences c WHERE c.activity_id = a.id)
         OR EXISTS (SELECT 1 FROM content_audiences c WHERE c.activity_id = a.id AND
             (c.enrollment_id = e.enrollment_id OR c.group_id IN
               (SELECT m.group_id FROM section_group_members m WHERE m.enrollment_id = e.enrollment_id)))
      ORDER BY 1`,
    [studentId],
  );
  return { sessions: sessions.map((r) => r.key), activities: activities.map((r) => r.key) };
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
    termId: TERM,
    termName: `Học kỳ thử ${TERM}`,
    academicYear: '2026-2027',
    startDate: vn('2027-01-04'),
    endDate: vn('2027-05-30', '23:59:59'),
    isCurrent: false,
  });
  const students = await uploadAndValidate(ds, 'tst-01_sinh_vien.csv', demoStudentsCsv());
  await confirmAndLoad(ds, students.id);
});

afterAll(async () => {
  await cleanupDemo(ds);
  await closeDataSource();
});

describe('Lỗi theo nhóm và ký hiệu điểm danh (xem trước)', () => {
  it('em nhóm 2 điểm danh buổi nhóm 1, em nhóm 1 nộp bài nhóm 2 → NOT_IN_AUDIENCE; ký hiệu lạ → UNMAPPED_STATUS', async () => {
    const files = templateFiles({
      'diem-danh-buoi': [
        `${SECTION},TSTK2411903,B02,P,,,`,
        `${SECTION},TSTK2411903,B04,X,,,`,
        `${SECTION},TSTK2411901,B09,P,,,`,
      ],
      'nop-bai': [`${SECTION},TSTK2411901,TH02,2027-01-21T20:00:00+07:00,`],
      'diem-bai': [`${SECTION},TSTK2411901,TH02,7,10,`],
      'mo-tai-lieu': [`${SECTION},TSTK2411903,TL02,2027-01-13T12:30:00+07:00`],
    });
    const { batchId } = await createImportBatch({ ...meta, files }, IMPORT_ACTOR, noEnqueue);
    await validateImportBatch(batchId);
    const batch = await batchOf(batchId);
    expect(batch).toMatchObject({ status: ImportBatchStatus.STAGED, errorRows: 6 });
    const errors = await listErrorRows(batchId, firstPage({ size: 50 }));
    const byFile = errors.items.map((e) => `${e.sourceFileName}:${e.errorReason}`).sort();
    expect(byFile).toEqual(
      [
        'tst-diem-bai.csv:NOT_IN_AUDIENCE',
        'tst-diem-danh-buoi.csv:NOT_IN_AUDIENCE',
        'tst-diem-danh-buoi.csv:INVALID_FORMAT',
        'tst-diem-danh-buoi.csv:UNMAPPED_STATUS',
        'tst-mo-tai-lieu.csv:NOT_IN_AUDIENCE',
        'tst-nop-bai.csv:NOT_IN_AUDIENCE',
      ].sort(),
    );
    await discardImportBatch(batchId, IMPORT_ACTOR);
  });
});

describe('Nạp đủ 14 file mẫu', () => {
  let batchId = '';

  it('xem trước: mọi dòng hợp lệ, bảng số dòng theo lớp học phần, 4 ký hiệu chờ xác nhận', async () => {
    const files = templateFiles();
    ({ batchId } = await createImportBatch({ ...meta, files }, IMPORT_ACTOR, noEnqueue));
    await validateImportBatch(batchId);
    const total = countDataLines(files);
    expect(await batchOf(batchId)).toMatchObject({
      status: ImportBatchStatus.STAGED,
      totalRows: total,
      successRows: total,
      errorRows: 0,
    });
    const detail = await getImportBatchDetail(batchId);
    expect(detail?.dataset?.sections).toHaveLength(1);
    const section = detail?.dataset?.sections[0];
    const parts = detail?.dataset?.parts.map((p) => p.key) ?? [];
    const countOf = (key: string) => section?.counts[parts.indexOf(key)];
    expect(section).toMatchObject({ sectionCode: SECTION, courseId: COURSE });
    expect([countOf('buoi-hoc'), countOf('diem-danh-buoi'), countOf('bai')]).toEqual([4, 7, 3]);
    expect(
      detail?.dataset?.statusMaps.map((m) => [m.acronym, m.suggested, m.confirmedMark]),
    ).toEqual([
      ['P', 'P', null],
      ['L', 'L', null],
      ['E', 'E', null],
      ['A', 'A', null],
    ]);
    expect(JSON.parse(JSON.stringify(detail?.dataset))).toEqual(detail?.dataset);
    // Mọi file (kể cả buổi / bài / nhóm không gắn sinh viên) ghi đúng học phần ở bảng file.
    expect(detail?.files.map((f) => f.courseIds)).toEqual(detail?.files.map(() => [COURSE]));
  });

  it('chưa xác nhận ký hiệu → không cho xác nhận nhập; xác nhận ký hiệu ghi Audit Log', async () => {
    await expect(confirmImportBatch(batchId, IMPORT_ACTOR, noEnqueue)).rejects.toMatchObject({
      code: 'STATUS_MAP_UNCONFIRMED',
    });
    await expect(
      confirmStatusMaps(batchId, [{ sectionCode: SECTION, acronym: 'Z', mark: 'P' }], IMPORT_ACTOR),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    const entries = (['P', 'L', 'E', 'A'] as const).map((mark) => ({
      sectionCode: SECTION,
      acronym: mark,
      mark,
    }));
    expect(await confirmStatusMaps(batchId, entries, IMPORT_ACTOR)).toEqual({ confirmed: 4 });
    expect(await confirmStatusMaps(batchId, entries, IMPORT_ACTOR)).toEqual({ confirmed: 0 });
    const [audit] = await ds.query<{ n: string }[]>(
      `SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'ATTENDANCE_STATUS_MAP_CONFIRMED' AND target_id = $1`,
      [batchId],
    );
    expect(Number(audit?.n)).toBe(1);
  });

  it('nạp: đủ bảng mới, ghi danh muộn, ngày truy cập đọc ra chuỗi YYYY-MM-DD', async () => {
    await confirmImportBatch(batchId, IMPORT_ACTOR, noEnqueue);
    await loadImportBatch(batchId, { retried: false, afterReconciled: noEnqueue });
    const loaded = await batchOf(batchId);
    expect(loaded).toMatchObject({ status: ImportBatchStatus.RECONCILED, errorRows: 0 });
    const counts = Object.fromEntries(
      await Promise.all(
        [
          'section_source_coverages',
          'section_groups',
          'section_group_members',
          'class_sessions',
          'session_attendances',
          'lms_activities',
          'content_audiences',
          'lms_due_overrides',
          'lms_quiz_attempts',
          'lms_assignment_submissions',
          'lms_grades',
          'learning_resources',
          'resource_views',
          'daily_activities',
        ].map(async (t) => [t, await countBy(t, batchId)] as const),
      ),
    );
    expect(counts).toEqual({
      section_source_coverages: 1,
      section_groups: 2,
      section_group_members: 4,
      class_sessions: 4,
      session_attendances: 7,
      lms_activities: 3,
      content_audiences: 3,
      lms_due_overrides: 1,
      lms_quiz_attempts: 4,
      lms_assignment_submissions: 3,
      lms_grades: 4,
      learning_resources: 2,
      resource_views: 3,
      daily_activities: 4,
    });
    const enrollments = await ds.getRepository(Enrollment).find({
      where: { termId: TERM, courseId: COURSE },
      order: { studentId: 'ASC' },
    });
    expect(enrollments.map((e) => [e.studentId, e.enrolledAt?.toISOString() ?? null])).toEqual([
      ['TSTK2411901', null],
      ['TSTK2411902', null],
      ['TSTK2411903', null],
      ['TSTK2411904', '2027-01-15T03:20:00.000Z'],
    ]);
    const day = await ds.getRepository(DailyActivity).findOneOrFail({
      where: { enrollmentId: enrollments[0]?.enrollmentId },
      order: { activityDate: 'ASC' },
    });
    expect(day.activityDate).toBe('2027-01-10');
    const [late] = await ds.query<{ mark: string; raw: string }[]>(
      `SELECT a.mark, a.raw_acronym AS raw FROM session_attendances a
         JOIN class_sessions s ON s.id = a.session_id
        WHERE s.session_key = 'B01' AND a.enrollment_id = $1`,
      [enrollments[1]?.enrollmentId],
    );
    expect(late).toEqual({ mark: 'L', raw: 'L' });
  });

  it('lớp chia 2 nhóm: mẫu số mỗi em chỉ gồm buổi / bài của nhóm mình', async () => {
    expect(await applicableKeys('TSTK2411901')).toEqual({
      sessions: ['B01', 'B02', 'B04'],
      activities: ['QZ01', 'TH01'],
    });
    expect(await applicableKeys('TSTK2411903')).toEqual({
      sessions: ['B01', 'B03', 'B04'],
      activities: ['QZ01', 'TH02'],
    });
  });

  it('hoàn tác: xóa dữ liệu lô tạo, giữ ghép ký hiệu điểm danh (cấu hình)', async () => {
    await rollbackImportBatch(batchId, IMPORT_ACTOR, noEnqueue);
    expect((await batchOf(batchId)).status).toBe(ImportBatchStatus.ROLLED_BACK);
    expect(await countBy('class_sessions', batchId)).toBe(0);
    expect(await countBy('session_attendances', batchId)).toBe(0);
    expect(
      await ds.getRepository(Enrollment).count({ where: { termId: TERM, courseId: COURSE } }),
    ).toBe(0);
    const [maps] = await ds.query<{ n: string }[]>(
      `SELECT COUNT(*) AS n FROM attendance_status_maps WHERE term_id = $1`,
      [TERM],
    );
    expect(Number(maps?.n)).toBe(4);
  });

  it('nạp lại sau hoàn tác: ký hiệu đã xác nhận dùng lại, không phải xác nhận lần 2', async () => {
    const { batchId: again } = await createImportBatch(
      { ...meta, files: templateFiles() },
      IMPORT_ACTOR,
      noEnqueue,
    );
    await validateImportBatch(again);
    const detail = await getImportBatchDetail(again);
    expect(detail?.dataset?.statusMaps.every((m) => m.confirmedMark !== null)).toBe(true);
    const loaded = await confirmAndLoad(ds, again);
    expect(loaded.status).toBe(ImportBatchStatus.RECONCILED);
    expect(await countBy('session_attendances', again)).toBe(7);
  });
});
