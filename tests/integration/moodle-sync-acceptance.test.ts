import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type DataSource } from 'typeorm';
import { closeDataSource, getDataSource } from '@/db/data-source';
import { Alert } from '@/db/entities/alert.entity';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { MoodleCourseLink } from '@/db/entities/moodle-course-link.entity';
import { MoodleSyncRun } from '@/db/entities/moodle-sync-run.entity';
import { Term } from '@/db/entities/term.entity';
import { ImportBatchStatus, ImportSource } from '@/db/enums';
import { getRollbackEligibility } from '@/modules/data-import/services/import-batch.service';
import {
  loadImportBatch,
  validateImportBatch,
} from '@/modules/data-import/services/import-processor.service';
import {
  listMoodleCourseRows,
  setMoodleLink,
} from '@/modules/data-import/services/moodle-link.service';
import {
  confirmMoodleSync,
  listReviewBatches,
} from '@/modules/data-import/services/moodle-review.service';
import {
  requestMoodleSync,
  runMoodleSync,
} from '@/modules/data-import/services/moodle-sync.service';
import { endOf, evaluate, vn } from '../helpers/demo-setup';
import {
  cleanupHk2,
  expectedTriggers,
  fixtureStudents,
  linkFixtureCourses,
  setupHk2,
  storedTriggers,
  toTestStudents,
} from '../helpers/hk2-2025';
import {
  confirmGuessedMarks,
  IMPORT_ACTOR,
  noEnqueue,
  useMemoryStorage,
} from '../helpers/import-helpers';
import { createFixtureMoodleClient, fixtureCourseId } from '../helpers/moodle-fixtures';

/**
 * Nghiệm thu đồng bộ Moodle: máy chủ Moodle giả trả phản hồi đã ghi của 2 khóa học HK2_2025 (14 sinh
 * viên / khóa) → bộ dữ liệu chuẩn → đường nạp 2 bước → đánh giá, so với `ket-qua-mong-doi.json`.
 */
let ds: DataSource;
const TERM = 'TSTHK2_25';
const OFFSET = 900_000;
const HDH = {
  moodleId: OFFSET + fixtureCourseId('010100089102'),
  section: 'TST100089102',
  course: 'TST1000891',
};
const TTNT = {
  moodleId: OFFSET + fixtureCourseId('010100089601'),
  section: 'TST100089601',
  course: 'TST1000896',
};
/** 1 người dùng Moodle KHÔNG có trong EWARS ở cả 2 khóa → bỏ qua, đếm riêng. */
const OUTSIDER = {
  userid: 99999,
  idnumber: 'NGOAI2411001',
  email: 'ngoai@student.ctuet.edu.vn',
  enrolled: 1767448458,
};
const client = createFixtureMoodleClient({
  transform: toTestStudents,
  newSymbols: true,
  courseIdOffset: OFFSET,
  patch: (s) => ({ ...s, students: [...s.students, OUTSIDER] }),
});
const syncAt = endOf('2026-05-17');
let students: ReadonlySet<string> = new Set();

const batchOf = (id: string | undefined) =>
  ds.getRepository(ImportBatch).findOneByOrFail({ id: id ?? '' });

async function sync(termId = TERM): Promise<MoodleSyncRun> {
  const { runIds } = await requestMoodleSync(termId, IMPORT_ACTOR, noEnqueue);
  return runMoodleSync(runIds[0] ?? '', {
    client,
    enqueueImport: noEnqueue,
    now: syncAt,
    fileNamePrefix: 'tst-',
  });
}

beforeAll(async () => {
  ds = await getDataSource();
  useMemoryStorage();
  const inCourses = await fixtureStudents(client);
  students = new Set(await setupHk2(ds, { termId: TERM }, (mssv) => inCourses.has(mssv)));
  await linkFixtureCourses(ds, TERM, client, [HDH, TTNT]);
}, 180_000);

afterAll(async () => {
  await cleanupHk2(ds);
  await closeDataSource();
});

describe('Đồng bộ Moodle: chế độ Chạy tay', () => {
  it('trang Kết nối: 2 khóa có mã lớp học phần 12 số, đã bật, tên học phần lấy từ tên khóa', async () => {
    const rows = await listMoodleCourseRows(TERM, client);
    expect(
      rows
        .map((r) => [r.moodleCourseId, r.linkable, r.link?.enabled, r.link?.courseName])
        .sort((a, b) => Number(a[0]) - Number(b[0])),
    ).toEqual([
      [HDH.moodleId, true, true, 'Hệ điều hành'],
      [TTNT.moodleId, true, true, 'Trí tuệ nhân tạo'],
    ]);
    expect(rows.map((r) => [r.otherTerm, r.startDate, r.startOutsideTerm])).toEqual([
      [null, '2026-01-05', false],
      [null, '2026-01-05', false],
    ]);
  });

  let runId = '';
  it('đồng bộ → mỗi khóa 1 đợt nhập bộ dữ liệu chuẩn (14 file), 0 dòng lỗi', async () => {
    const run = await sync();
    runId = run.id;
    expect(run.status).toBe('STAGED');
    expect(Object.keys(run.batchIds).sort()).toEqual([HDH.section, TTNT.section]);
    for (const [section, batchId] of Object.entries(run.batchIds)) {
      await validateImportBatch(batchId);
      const batch = await batchOf(batchId);
      expect([batch.dataType, batch.source]).toEqual(['COURSE_DATASET', ImportSource.MOODLE]);
      expect(batch.status, `${section}: ${batch.errorMessage ?? ''}`).toBe(
        ImportBatchStatus.STAGED,
      );
      expect([section, batch.errorRows]).toEqual([section, 0]);
      expect(batch.successRows).toBeGreaterThan(1000);
    }
    // Sinh viên Moodle chưa có trong EWARS: bỏ qua, đếm riêng ở từng khóa (không thành dòng lỗi).
    expect(
      run.stats?.courses.map((c) => [c.sectionCode, c.students, c.sessions, c.unknownStudents]),
    ).toEqual([
      [HDH.section, 14, 15, 1],
      [TTNT.section, 14, 15, 1],
    ]);
    const link = await ds
      .getRepository(MoodleCourseLink)
      .findOneByOrFail({ termId: TERM, moodleCourseId: HDH.moodleId });
    expect(link.unknownStudents).toEqual([
      { moodleUserId: OUTSIDER.userid, idnumber: OUTSIDER.idnumber, email: OUTSIDER.email },
    ]);
    // Lần đầu có dữ liệu → "lần đầu nhận dữ liệu", không liệt kê từng em.
    expect(run.stats?.courses.map((c) => [c.changes?.first, c.changes?.items.length])).toEqual([
      [true, 0],
      [true, 0],
    ]);
    const review = await listReviewBatches(TERM);
    expect(review.map((b) => [b.runId, b.reason])).toEqual([
      [runId, 'SYMBOL'],
      [runId, 'SYMBOL'],
    ]);
  });

  it('chưa ghép ký hiệu điểm danh → chưa xác nhận được', async () => {
    await expect(confirmMoodleSync(runId, IMPORT_ACTOR, noEnqueue)).rejects.toMatchObject({
      code: 'STATUS_MAP_UNCONFIRMED',
    });
  });

  it('ghép ký hiệu → xác nhận → đánh giá hết tuần 10 và 15: khớp kết quả tính độc lập', async () => {
    const run = await ds.getRepository(MoodleSyncRun).findOneByOrFail({ id: runId });
    for (const id of Object.values(run.batchIds)) await confirmGuessedMarks(await batchOf(id));
    expect(await confirmMoodleSync(runId, IMPORT_ACTOR, noEnqueue)).toEqual({
      confirmed: 2,
      held: [],
    });
    for (const id of Object.values(run.batchIds)) {
      await loadImportBatch(id, { retried: false, afterReconciled: noEnqueue });
    }
    for (const [week, date] of [
      [10, '2026-03-15'],
      [15, '2026-04-19'],
    ] as const) {
      const evaluationId = await evaluate(TERM, endOf(date));
      const expected = [HDH, TTNT].flatMap((c) =>
        expectedTriggers(week, { section: c.section, students }),
      );
      expect(expected.length).toBeGreaterThan(5);
      expect(await storedTriggers(ds, evaluationId)).toEqual(expected.sort());
    }
    const alerts = await ds.getRepository(Alert).findBy({ termId: TERM });
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts.every((a) => a.isReferenceOnly)).toBe(true);
  });

  it('đợt nhập từ Moodle không hoàn tác được (Moodle là nguồn gốc)', async () => {
    const run = await ds.getRepository(MoodleSyncRun).findOneByOrFail({ id: runId });
    expect(await getRollbackEligibility(await batchOf(run.batchIds[HDH.section]))).toMatchObject({
      allowed: false,
    });
  });

  it('đồng bộ lại khi Moodle không đổi → "Không có thay đổi", không tạo đợt nhập mới', async () => {
    const before = await ds.getRepository(ImportBatch).countBy({ termId: TERM });
    const run = await sync();
    expect(run.status).toBe('NO_CHANGE');
    expect(run.batchIds).toEqual({});
    expect(run.stats?.courses.map((c) => c.unchanged)).toEqual([true, true]);
    expect(await ds.getRepository(ImportBatch).countBy({ termId: TERM })).toBe(before);
  });
});

/** Lỗi 18/12: nối khóa Moodle của học kỳ này vào học kỳ sau làm dữ liệu lọt sang. */
describe('1 khóa Moodle chỉ nối 1 học kỳ', () => {
  const TERM2 = 'TSTHK3_25';

  beforeAll(async () => {
    await ds.getRepository(Term).insert({
      termId: TERM2,
      termName: 'Học kỳ thử Moodle 2',
      academicYear: '2025-2026',
      startDate: vn('2026-06-01'),
      endDate: vn('2026-09-27', '23:59:59'),
      isCurrent: false,
    });
  });

  it('trang Kết nối học kỳ sau: ghi khóa đã nối học kỳ trước + ngày bắt đầu ngoài học kỳ; bật → từ chối', async () => {
    const rows = await listMoodleCourseRows(TERM2, client);
    expect(rows.map((r) => [r.otherTerm?.termId, r.startOutsideTerm, r.link])).toEqual([
      [TERM, true, null],
      [TERM, true, null],
    ]);
    const input = { termId: TERM2, moodleCourseId: HDH.moodleId };
    await expect(
      setMoodleLink({ ...input, enabled: true }, IMPORT_ACTOR, client),
    ).rejects.toMatchObject({ code: 'MOODLE_COURSE_IN_OTHER_TERM' });
    expect(await ds.getRepository(MoodleCourseLink).countBy({ termId: TERM2 })).toBe(0);
    // Tắt (không đưa dữ liệu vào đâu) thì vẫn được — không chặn thao tác vô hại.
    await setMoodleLink({ ...input, enabled: false }, IMPORT_ACTOR, client);
    await ds.getRepository(MoodleCourseLink).delete({ termId: TERM2 });
  });

  it('liên kết cũ (tạo trước khi chặn): buổi, bài của học kỳ trước đều bị loại TERM_MISMATCH', async () => {
    const link = await ds
      .getRepository(MoodleCourseLink)
      .findOneByOrFail({ termId: TERM, moodleCourseId: HDH.moodleId });
    await ds.getRepository(MoodleCourseLink).insert({
      moodleCourseId: link.moodleCourseId,
      termId: TERM2,
      sectionCode: link.sectionCode,
      courseId: link.courseId,
      courseName: link.courseName,
      moodleShortname: link.moodleShortname,
      moodleFullname: link.moodleFullname,
      enabled: true,
      unknownStudents: [],
      seenStudentIds: [],
      leftStudents: [],
      seenActivities: [],
      removedActivities: [],
      updatedBy: IMPORT_ACTOR,
    });
    const run = await sync(TERM2);
    const batchId = run.batchIds[HDH.section] ?? '';
    await validateImportBatch(batchId);
    const reasons: { reason: string; n: number }[] = await ds.query(
      `SELECT error_reason AS reason, count(*)::int AS n FROM import_error_rows
       WHERE import_batch_id = $1 GROUP BY 1 ORDER BY 2 DESC`,
      [batchId],
    );
    expect(reasons.find((r) => r.reason === 'TERM_MISMATCH')?.n).toBeGreaterThan(20);
    const batch = await batchOf(batchId);
    // Quá 10% dòng lỗi: chế độ Tự động cũng không tự nạp.
    expect(batch.errorRows).toBeGreaterThan(batch.totalRows * 0.1);
  });
});
