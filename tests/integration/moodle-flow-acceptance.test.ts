import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type DataSource } from 'typeorm';
import { closeDataSource, getDataSource } from '@/db/data-source';
import { MoodleConnectionState } from '@/db/entities/moodle-connection-state.entity';
import { MoodleCourseLink } from '@/db/entities/moodle-course-link.entity';
import { MoodleSyncRun } from '@/db/entities/moodle-sync-run.entity';
import { UpdateNotification } from '@/db/entities/update-notification.entity';
import { type AttendanceMark, ImportBatchStatus } from '@/db/enums';
import { MOODLE_SYSTEM_USER_ID } from '@/lib/system-accounts';
import { MoodleError } from '@/modules/data-import/moodle/client';
import { validateImportBatch } from '@/modules/data-import/services/import-processor.service';
import {
  autoConfirmMoodleBatch,
  confirmMoodleSymbols,
  flushMoodleEvents,
  listPendingSymbols,
  type MoodleAutoDeps,
  pollMoodleCourses,
} from '@/modules/data-import/services/moodle-auto.service';
import { setMoodleCourseStates } from '@/modules/data-import/services/moodle-course-state.service';
import { listMoodleActivity } from '@/modules/data-import/services/moodle-flow.service';
import { getMoodleOverview } from '@/modules/data-import/services/moodle-overview.service';
import {
  confirmMoodleSync,
  listReviewBatches,
} from '@/modules/data-import/services/moodle-review.service';
import {
  findNewMoodleCourses,
  saveMoodleRule,
} from '@/modules/data-import/services/moodle-rule.service';
import {
  createSyncRun,
  requestMoodleSync,
  runMoodleSync,
} from '@/modules/data-import/services/moodle-sync.service';
import { requestEvaluationAfterImport } from '@/modules/rule-engine/services/evaluation-run.service';
import { endOf } from '../helpers/demo-setup';
import { cleanupHk2, fixtureStudents, setupHk2, toTestStudents } from '../helpers/hk2-2025';
import { IMPORT_ACTOR, noEnqueue, useMemoryStorage } from '../helpers/import-helpers';
import {
  createFixtureMoodleClient,
  fixtureCourseId,
  FIXTURE_CATEGORIES,
  type FixtureCourse,
} from '../helpers/moodle-fixtures';
import { keepMoodleState } from '../helpers/moodle-state';

/**
 * Phase 18b (docs/rules/12): tự nhận lớp theo quy tắc, mỗi lớp chạy độc lập, Moodle không trả lời thì
 * dừng sớm + báo chuông 1 lần, job chạy lại đọc tiếp lớp còn thiếu.
 */
let ds: DataSource;
let restore: () => Promise<void> = () => Promise.resolve();
const TERM = 'TSTHK2_25';
const OFFSET = 910_000;
const HDH = OFFSET + fixtureCourseId('010100089102');
const TTNT = OFFSET + fixtureCourseId('010100089601');
const [FACULTY, SEMESTER] = FIXTURE_CATEGORIES.map((c) => c.id) as [number, number];
/** Mã lớp 12 chữ số riêng của test. */
const CODES: Record<number, string> = { [HDH]: '990100089102', [TTNT]: '990100089601' };
const syncAt = endOf('2026-04-19');

let extra: Partial<FixtureCourse>[] = [];
let failing: (fn: string, courseId: number) => Error | null = () => null;
const client = createFixtureMoodleClient({
  transform: toTestStudents,
  newSymbols: true,
  courseIdOffset: OFFSET,
  patchCourses: (courses) => {
    const list = courses.map((c) => ({ ...c, idnumber: CODES[c.id] ?? c.idnumber }));
    return [...list, ...extra.map((e) => ({ ...list[0], ...e }))];
  },
  fail: (fn, params) => failing(fn, Number(params.courseid)),
});
const timeout = () => new MoodleError('TIMEOUT', 'Moodle không trả lời sau 30 giây.');
const deps: MoodleAutoDeps = {
  client,
  now: syncAt,
  enqueueImport: noEnqueue,
  enqueueEvaluation: noEnqueue,
  fileNamePrefix: 'tst-',
  termId: TERM,
  scheduleDue: () => Promise.resolve(),
};
const flush = { client, enqueueFlush: () => Promise.resolve() };
const links = () =>
  ds
    .getRepository(MoodleCourseLink)
    .find({ where: { termId: TERM }, order: { moodleCourseId: 'ASC' } });
const linkOf = (moodleCourseId: number) =>
  ds.getRepository(MoodleCourseLink).findOneByOrFail({ termId: TERM, moodleCourseId });
const snapshotCalls = () =>
  client.calls
    .filter((c) => c.fn === 'local_ewars_get_course_snapshot')
    .map((c) => Number(c.params.courseid));

beforeAll(async () => {
  ds = await getDataSource();
  useMemoryStorage();
  restore = await keepMoodleState(ds);
  const inCourses = await fixtureStudents(client);
  await setupHk2(ds, { termId: TERM }, (mssv) => inCourses.has(mssv));
}, 180_000);

beforeEach(() => {
  extra = [];
  failing = () => null;
  client.calls.length = 0;
});

afterAll(async () => {
  await cleanupHk2(ds);
  await restore();
  await closeDataSource();
});

describe('Tự nhận lớp học phần', () => {
  it('chưa bật quy tắc → lịch dò không nhận lớp nào', async () => {
    expect(await pollMoodleCourses(deps)).toEqual([]);
    expect(await links()).toEqual([]);
  });

  it('chọn danh mục cha → nhận khóa ở danh mục con, bỏ khóa thiếu mã / ngoài học kỳ / danh mục khác', async () => {
    extra = [
      { id: OFFSET + 1, idnumber: 'HDH-03', fullname: 'Hệ điều hành (nhóm 03)' },
      { id: OFFSET + 2, idnumber: '990100089103', startdate: 1_786_000_000 },
      { id: OFFSET + 3, idnumber: '990100089104', categories: [{ id: 9999, name: 'Khoa khác' }] },
    ];
    const rule = { termId: TERM, autoLink: true, categoryIds: [FACULTY] };
    expect(await saveMoodleRule(rule, IMPORT_ACTOR, flush)).toEqual({ linked: 2 });
    const linked = await links();
    expect(
      linked.map((l) => [l.moodleCourseId, l.enabled, l.syncMode, l.autoLinked, l.courseId]),
    ).toEqual([
      [HDH, true, 'AUTO', true, '9901000891'],
      [TTNT, true, 'AUTO', true, '9901000896'],
    ]);
    expect(linked.every((l) => l.pendingEventAt !== null)).toBe(true); // đọc ngay ở lần gom tới
    expect(linked[0]).toMatchObject({
      moodleCategory: 'Khoa thử / Học kỳ thử',
      moodleCounts: { students: 14, sessions: 15, activities: 13 },
      updatedBy: MOODLE_SYSTEM_USER_ID,
    });
    // Khóa thiếu mã được nêu để Admin ghi mã trên Moodle; khóa ngoài học kỳ thì không.
    const { todo, categories } = await getMoodleOverview(TERM, client);
    expect(todo.missingCode.map((c) => c.idnumber)).toEqual(['HDH-03']);
    expect(categories.find((c) => c.id === SEMESTER)).toMatchObject({
      name: 'Khoa thử / Học kỳ thử',
      eligible: 2,
    });
    const audits = await ds.query<{ action: string }[]>(
      `SELECT action FROM audit_logs WHERE target_type = 'Term' AND target_id = $1
         AND action LIKE 'MOODLE%' ORDER BY action`,
      [TERM],
    );
    expect(audits.map((a) => a.action)).toEqual([
      'MOODLE_COURSES_AUTO_LINKED',
      'MOODLE_RULE_UPDATED',
    ]);
  });

  it('Admin tắt 1 lớp → tìm lớp mới không bật lại; lớp mở thêm trên Moodle được nhận', async () => {
    const off = { termId: TERM, moodleCourseIds: [TTNT], state: 'OFF' as const };
    expect(await setMoodleCourseStates(off, IMPORT_ACTOR, flush)).toMatchObject({ changed: 1 });
    expect(await findNewMoodleCourses(TERM, flush)).toEqual({ linked: 0 });
    expect((await links()).map((l) => l.enabled)).toEqual([true, false]);
    extra = [{ id: OFFSET + 5, idnumber: '990100089105' }];
    expect(await findNewMoodleCourses(TERM, flush)).toEqual({ linked: 1 });
    const on = { ...off, state: 'AUTO' as const };
    expect(await setMoodleCourseStates(on, IMPORT_ACTOR, flush)).toMatchObject({ changed: 1 });
  });
});

describe('Mỗi lớp chạy độc lập', () => {
  it('1 lớp không đọc được → các lớp khác vẫn tạo đợt nhập; lớp lỗi nêu ở "Cần xử lý" + chuông', async () => {
    extra = [{ id: OFFSET + 5, idnumber: '990100089105' }];
    // Khóa thứ 3 không có dữ liệu trong máy chủ giả → lỗi riêng của lớp đó.
    const run = await flushMoodleEvents(TERM, deps);
    expect(run?.status).toBe('STAGED');
    expect(Object.keys(run?.batchIds ?? {}).sort()).toEqual([CODES[HDH], CODES[TTNT]]);
    expect(run?.errorMessage).toBe('Không đọc được 1/3 lớp học phần.');
    const { todo } = await getMoodleOverview(TERM, client);
    expect(todo.readErrors.map((e) => e.sectionCode)).toEqual(['990100089105']);
    const bell = await ds
      .getRepository(UpdateNotification)
      .findBy({ termId: TERM, kind: 'MOODLE_REVIEW', recipientId: IMPORT_ACTOR });
    expect(bell).toHaveLength(1);
    expect(bell[0]?.body).toContain('990100089105');
  });

  it('xác nhận ký hiệu cho 1 lớp trước → lớp đó nhập, lớp còn vướng được giữ lại và nêu tên', async () => {
    const [run] = await ds
      .getRepository(MoodleSyncRun)
      .find({ where: { termId: TERM }, order: { createdAt: 'DESC' }, take: 1 });
    for (const id of Object.values(run?.batchIds ?? {})) await validateImportBatch(id);
    const first = run?.batchIds[CODES[HDH] ?? ''] ?? '';
    await ds.query(
      `INSERT INTO attendance_status_maps (term_id, section_code, acronym, mark, guessed, confirmed_by, confirmed_at)
       SELECT $1, $2, x, x::attendance_mark, false, $3, now() FROM unnest(ARRAY['P','L','E','A']) x`,
      [TERM, CODES[HDH], IMPORT_ACTOR],
    );
    expect(await confirmMoodleSync(run?.id ?? '', IMPORT_ACTOR, noEnqueue)).toEqual({
      confirmed: 1,
      held: [{ sectionCode: CODES[TTNT], reason: 'STATUS_MAP_UNCONFIRMED' }],
    });
    expect((await listReviewBatches(TERM)).map((b) => [b.sectionCode, b.reason])).toEqual([
      [CODES[TTNT], 'SYMBOL'],
    ]);
    // Xác nhận nốt ký hiệu → lớp kia tự nhập tiếp, không cần bấm thêm.
    const entries = (await listPendingSymbols(TERM)).map((s) => ({
      ...s,
      mark: s.suggested as AttendanceMark,
    }));
    expect(await confirmMoodleSymbols(TERM, entries, IMPORT_ACTOR, noEnqueue)).toMatchObject({
      released: 1,
    });
    expect(await autoConfirmMoodleBatch(first, noEnqueue)).not.toBe('NEEDS_REVIEW');
  });

  it('nhiều lớp cùng nhập → gom 1 lần đánh giá, chờ 15 giây; 1 lớp đổi lẻ → đánh giá ngay', async () => {
    const [run] = await ds
      .getRepository(MoodleSyncRun)
      .find({ where: { termId: TERM }, order: { createdAt: 'DESC' }, take: 1 });
    const [hdh, ttnt] = [HDH, TTNT].map((id) => run?.batchIds[CODES[id] ?? ''] ?? '');
    const queued: [string, number | undefined][] = [];
    const enqueue = (id: string, delayMs?: number) => {
      queued.push([id, delayMs]);
      return Promise.resolve();
    };
    const done = (id = '') =>
      requestEvaluationAfterImport(
        { id, termId: TERM, summary: { confirmedBy: MOODLE_SYSTEM_USER_ID } },
        enqueue,
      );
    // Lớp kia đã xác nhận, đang chờ nhập → lần đánh giá chờ; lớp kia nhập xong thì dùng chung lần đó.
    const shared = await done(hdh);
    expect(queued).toEqual([[shared, 15_000]]);
    expect(await done(ttnt)).toBeNull();
    expect(queued).toHaveLength(1);
    await ds.query(`DELETE FROM evaluation_runs WHERE id = $1`, [shared]);
    await ds.query(`UPDATE import_batches SET status = 'RECONCILED' WHERE id = $1`, [ttnt]);
    const alone = await done(hdh);
    expect(queued[1]).toEqual([alone, 0]);
    await ds.query(`DELETE FROM evaluation_runs WHERE id = $1`, [alone]);
    await ds.query(`UPDATE import_batches SET status = 'STAGED' WHERE id = $1`, [ttnt]);
  });

  it('job chạy lại sau khi worker dừng → chỉ đọc lớp chưa đọc', async () => {
    const [hdh, ttnt] = [await linkOf(HDH), await linkOf(TTNT)];
    const runId = await createSyncRun(
      {
        termId: TERM,
        trigger: 'SCHEDULED',
        mode: 'AUTO',
        requestedBy: MOODLE_SYSTEM_USER_ID,
        linkIds: [hdh.id, ttnt.id],
      },
      2,
    );
    const done = { linkId: hdh.id, sectionCode: hdh.sectionCode, unchanged: true };
    await ds.query(
      `UPDATE moodle_sync_runs SET status = 'RUNNING', stats = $2::jsonb WHERE id = $1`,
      [runId, JSON.stringify({ total: 2, courses: [{ ...done, error: null }] })],
    );
    const run = await runMoodleSync(runId, deps);
    expect(snapshotCalls()).toEqual([TTNT]);
    expect(run.stats?.courses.map((c) => c.sectionCode)).toEqual([CODES[HDH], CODES[TTNT]]);
  });
});

describe('Moodle không trả lời', () => {
  const bells = async (kind: 'MOODLE_DOWN' | 'MOODLE_UP', since: Date) =>
    (await ds.getRepository(UpdateNotification).findBy({ kind, recipientId: IMPORT_ACTOR })).filter(
      (b) => b.createdAt >= since && b.readAt === null,
    ).length;
  const status = async () =>
    (await ds.getRepository(MoodleConnectionState).findOneByOrFail({ id: 1 })).status;

  it('treo giữa chừng → dừng sau 2 lớp, lớp còn lại không thử, đánh dấu đọc bù', async () => {
    failing = (fn) => (fn === 'local_ewars_get_course_snapshot' ? timeout() : null);
    const { runIds } = await requestMoodleSync(TERM, IMPORT_ACTOR, noEnqueue);
    const since = new Date();
    const run = await runMoodleSync(runIds[0] ?? '', deps);
    expect(run.status).toBe('FAILED');
    expect(snapshotCalls()).toHaveLength(2);
    expect(run.stats?.courses.map((c) => c.skipped ?? false)).toEqual([false, false, true]);
    expect((await links()).every((l) => l.pendingEventAt !== null)).toBe(true);
    expect(await status()).toBe('DOWN');
    expect(await bells('MOODLE_DOWN', since)).toBe(1);
    // "Vừa diễn ra": các lớp chưa đọc gộp 1 dòng.
    const [skipped] = (await listMoodleActivity(TERM)).filter((a) => a.status === 'UNREACHABLE');
    expect(skipped).toMatchObject({ sections: 1, sectionCode: null });
  });

  it('gọi thử không được → không đọc lớp nào, không báo chuông lần 2', async () => {
    failing = () => timeout();
    const since = new Date();
    expect(await pollMoodleCourses(deps)).toEqual([]);
    expect(snapshotCalls()).toEqual([]);
    expect(await bells('MOODLE_DOWN', since)).toBe(0);
    // Trang vẫn hiện các lớp đã nối với số đếm lần gần nhất.
    const { sections } = await getMoodleOverview(TERM, null);
    expect(sections).toHaveLength(3);
    expect(sections[0]?.moodle).toEqual({ students: 14, sessions: 15, activities: 13 });
  });

  it('Moodle chạy lại → chuông "đã có lại kết nối", đọc bù, xóa dòng lỗi cũ', async () => {
    const since = new Date();
    // Quá 2 phút kể từ dấu chờ: job gom đã mất, lịch dò tự đọc bù.
    await ds.query(
      `UPDATE moodle_course_links SET pending_event_at = now() - interval '5 minutes' WHERE term_id = $1`,
      [TERM],
    );
    const [run] = await pollMoodleCourses(deps);
    expect(await status()).toBe('UP');
    expect(await bells('MOODLE_UP', since)).toBe(1);
    expect(run?.trigger).toBe('SCHEDULED');
    expect([(await linkOf(HDH)).lastError, (await linkOf(TTNT)).lastError]).toEqual([null, null]);
    const statuses = await ds.query<{ status: string }[]>(
      `SELECT DISTINCT b.status FROM import_batches b WHERE b.term_id = $1`,
      [TERM],
    );
    expect(statuses.map((s) => s.status)).not.toContain(ImportBatchStatus.REJECTED);
  });
});
