import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type DataSource } from 'typeorm';
import { closeDataSource, getDataSource } from '@/db/data-source';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { MoodleCourseLink } from '@/db/entities/moodle-course-link.entity';
import { type MoodleSyncRun } from '@/db/entities/moodle-sync-run.entity';
import { RuleTrigger } from '@/db/entities/rule-trigger.entity';
import { UpdateNotification } from '@/db/entities/update-notification.entity';
import { type AttendanceMark, ImportBatchStatus, Severity } from '@/db/enums';
import { getEnv } from '@/lib/env';
import { MOODLE_SYSTEM_USER_ID } from '@/lib/system-accounts';
import {
  listUpdateNotifications,
  notifyEvaluationCompleted,
} from '@/modules/alerts/services/update-notification.service';
import { confirmStatusMaps } from '@/modules/data-import/services/attendance-status-map.service';
import {
  loadImportBatch,
  validateImportBatch,
} from '@/modules/data-import/services/import-processor.service';
import { readSummary } from '@/modules/data-import/services/import-summary';
import {
  autoConfirmMoodleBatch,
  flushMoodleEvents,
  type MoodleAutoDeps,
  pollMoodleCourses,
  recordMoodleEvent,
  retryAutoConfirm,
  confirmMoodleSymbols,
  listPendingSymbols,
  notifyIfBatchNeedsReview,
  runMoodleDueJob,
} from '@/modules/data-import/services/moodle-auto.service';
import { getMoodleActivity } from '@/modules/data-import/services/moodle-activity.service';
import { setMoodleCourseStates } from '@/modules/data-import/services/moodle-course-state.service';
import {
  getMoodleFlow,
  listMoodleActivity,
} from '@/modules/data-import/services/moodle-flow.service';
import { getMoodleOverview } from '@/modules/data-import/services/moodle-overview.service';
import { type MoodleDueJob } from '@/modules/data-import/services/moodle-queue';
import {
  confirmMoodleSync,
  listReviewBatches,
} from '@/modules/data-import/services/moodle-review.service';
import {
  requestMoodleSync,
  runMoodleSync,
} from '@/modules/data-import/services/moodle-sync.service';
import { requestEvaluationAfterImport } from '@/modules/rule-engine/services/evaluation-run.service';
import { endOf, evaluate } from '../helpers/demo-setup';
import {
  cleanupHk2,
  fixtureStudents,
  HK2_ADVISOR,
  linkFixtureCourses,
  setupHk2,
  toTestStudents,
} from '../helpers/hk2-2025';
import { IMPORT_ACTOR, noEnqueue, useMemoryStorage } from '../helpers/import-helpers';
import {
  createFixtureMoodleClient,
  fixtureCourseId,
  type RawSnapshot,
} from '../helpers/moodle-fixtures';

/**
 * Chế độ Tự động (docs/tich-hop-moodle.md 4a–4c, 9c) với máy chủ Moodle giả (2 khóa học của
 * HK2_2025, 14 sinh viên / khóa). Kịch bản: lớp Thủ công đang chờ → bật Tự động → hỏi ký hiệu lạ 1 lần
 * cho mọi lớp → tự nạp; sự kiện điểm danh vắng → tự nạp → cảnh báo; sửa lại như cũ vẫn nạp; đợt nhập nhiều lỗi / có ký hiệu lạ chờ Admin; chặn
 * xác nhận dữ liệu cũ; lịch dò thay đổi; rời khóa; job hạn nộp.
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
const syncAt = endOf('2026-04-19');
/** Sinh viên không có dấu hiệu điểm danh nào, bị sửa thành vắng ở Hệ điều hành. */
const TARGET = 'TSTB2411904';

/** Thay đổi "trên Moodle" — áp lên ảnh chụp khóa học đã ghi. */
type Patch = (s: RawSnapshot) => RawSnapshot;
let patches: Patch[] = [];
const client = createFixtureMoodleClient({
  transform: toTestStudents,
  newSymbols: true,
  courseIdOffset: OFFSET,
  patch: (snapshot) => patches.reduce((s, p) => p(s), snapshot),
});
const onlyHdh =
  (p: Patch): Patch =>
  (s) =>
    s.course.id === HDH.moodleId ? p(s) : s;
/** Sinh viên vắng không phép (A) mọi buổi đã điểm danh của Hệ điều hành. */
const absentAll = (mssv: string): Patch =>
  onlyHdh((s) => {
    const userId = s.students.find((u) => u.idnumber === mssv)?.userid;
    const absent = s.statuses.find((x) => x.acronym === 'A')?.id ?? 0;
    return {
      ...s,
      marks: s.marks.map((m) => (m.userid === userId ? { ...m, statusid: absent } : m)),
    };
  });
/** Buổi học bị đặt nhầm sang năm khác → mọi dòng điểm danh ngoài học kỳ. */
const wrongYear: Patch = onlyHdh((s) => ({
  ...s,
  sessions: s.sessions.map((x) => ({ ...x, start: x.start + 366 * 24 * 3600 })),
}));
/** Giảng viên thêm trạng thái điểm danh riêng, hệ thống không đoán được nghĩa. */
const newSymbol: Patch = onlyHdh((s) => ({
  ...s,
  statuses: [...s.statuses, { id: 999, acronym: 'X9', description: 'Khác', deleted: 0 }],
  marks: s.marks.map((m, i) => (i === 0 ? { ...m, statusid: 999 } : m)),
}));
const unenrol = (mssv: string): Patch =>
  onlyHdh((s) => ({ ...s, students: s.students.filter((u) => u.idnumber !== mssv) }));

const flushed: string[] = [];
const dueJobs: MoodleDueJob[] = [];
const deps: MoodleAutoDeps = {
  client,
  now: syncAt,
  enqueueImport: noEnqueue,
  enqueueEvaluation: noEnqueue,
  fileNamePrefix: 'tst-',
  termId: TERM,
  scheduleDue: (jobs) => {
    dueJobs.push(...jobs);
    return Promise.resolve();
  },
};
const captureFlush = (termId: string) => {
  flushed.push(termId);
  return Promise.resolve();
};
const eventIds: string[] = [];

const linkOf = (moodleId: number) =>
  ds.getRepository(MoodleCourseLink).findOneByOrFail({ termId: TERM, moodleCourseId: moodleId });
const batchOf = (id: string | undefined) =>
  ds.getRepository(ImportBatch).findOneByOrFail({ id: id ?? '' });

/** Worker làm sau khi lần đồng bộ Tự động tạo lô: kiểm tra → tự xác nhận → nạp. */
async function processAutoBatches(run: MoodleSyncRun): Promise<string[]> {
  const outcomes: string[] = [];
  for (const batchId of Object.values(run.batchIds)) {
    await validateImportBatch(batchId);
    const outcome = await autoConfirmMoodleBatch(batchId, noEnqueue);
    outcomes.push(outcome);
    if (outcome === 'CONFIRMED') {
      await loadImportBatch(batchId, { retried: false, afterReconciled: noEnqueue });
    }
  }
  return outcomes;
}

async function moodleEvent(eventName: string, moodleCourseId = HDH.moodleId) {
  const eventId = randomUUID();
  eventIds.push(eventId);
  const event = { eventId, eventName, moodleCourseId, objectId: 1, occurredAt: syncAt };
  return { eventId, result: await recordMoodleEvent(event, syncAt, captureFlush) };
}

async function cleanup(): Promise<void> {
  await cleanupHk2(ds);
  if (eventIds.length) {
    await ds.query(`DELETE FROM moodle_event_inbox WHERE event_id = ANY($1::uuid[])`, [eventIds]);
  }
}

beforeAll(async () => {
  ds = await getDataSource();
  useMemoryStorage();
  await cleanup();
  const inCourses = await fixtureStudents(client);
  await setupHk2(ds, { termId: TERM }, (mssv) => inCourses.has(mssv));
  await linkFixtureCourses(ds, TERM, client, [HDH, TTNT]);
}, 180_000);

afterAll(async () => {
  await cleanup();
  await closeDataSource();
});

describe('Đồng bộ Moodle — chế độ Tự động', () => {
  it('lớp Thủ công còn dữ liệu chờ → không đọc chồng; bật Tự động cả loạt → thay bằng bản đọc mới', async () => {
    const { runIds } = await requestMoodleSync(TERM, IMPORT_ACTOR, noEnqueue);
    expect(runIds).toHaveLength(1);
    const manual = await runMoodleSync(runIds[0] ?? '', { ...deps, scheduleDue: undefined });
    for (const id of Object.values(manual.batchIds)) await validateImportBatch(id);
    expect(dueJobs).toHaveLength(0); // Thủ công không đặt job hạn nộp
    await expect(requestMoodleSync(TERM, IMPORT_ACTOR, noEnqueue)).rejects.toMatchObject({
      code: 'SYNC_PENDING',
    });
    const result = await setMoodleCourseStates(
      { termId: TERM, moodleCourseIds: [HDH.moodleId, TTNT.moodleId], state: 'AUTO' },
      IMPORT_ACTOR,
      { client, enqueueFlush: captureFlush },
    );
    expect(result).toEqual({ changed: 2, skipped: [] });
    expect(flushed).toEqual([TERM]); // 1 lần đọc cho cả loạt
    for (const id of Object.values(manual.batchIds)) {
      expect((await batchOf(id)).status).toBe(ImportBatchStatus.DISCARDED);
    }
  });

  it('lần đầu Tự động: ký hiệu chưa từng gặp → hỏi 1 lần cho mọi lớp, xác nhận xong tự nạp cả 2 lớp', async () => {
    const run = await flushMoodleEvents(TERM, deps);
    expect(run).toMatchObject({ trigger: 'EVENT', mode: 'AUTO', status: 'STAGED' });
    expect(run?.requestedBy).toBe(MOODLE_SYSTEM_USER_ID);
    expect(await processAutoBatches(run!)).toEqual(['NEEDS_REVIEW', 'NEEDS_REVIEW']);
    // 2 lớp cùng vướng → 1 chuông / Admin, có việc mới thì cập nhật chính chuông đó.
    for (const id of Object.values(run?.batchIds ?? {})) {
      await notifyIfBatchNeedsReview(id, 'NEEDS_REVIEW');
    }
    const bells = await ds
      .getRepository(UpdateNotification)
      .findBy({ termId: TERM, kind: 'MOODLE_REVIEW', recipientId: IMPORT_ACTOR });
    expect(bells.map((b) => [b.title, b.readAt])).toEqual([
      ['Moodle: 2 lớp học phần cần xem', null],
    ]);
    const symbols = await listPendingSymbols(TERM);
    expect(symbols.map((s) => [s.acronym, s.suggested, s.sectionCodes.length])).toEqual([
      ['A', 'A', 2],
      ['E', 'E', 2],
      ['L', 'L', 2],
      ['P', 'P', 2],
    ]);
    const entries = symbols.map((s) => ({
      acronym: s.acronym,
      description: s.description,
      mark: s.suggested as AttendanceMark,
    }));
    expect(await confirmMoodleSymbols(TERM, entries, IMPORT_ACTOR, noEnqueue)).toEqual({
      confirmed: 4,
      released: 2,
    });
    expect(await listPendingSymbols(TERM)).toEqual([]);
    for (const id of Object.values(run?.batchIds ?? {})) {
      await loadImportBatch(id, { retried: false, afterReconciled: noEnqueue });
      expect((await batchOf(id)).status).toBe(ImportBatchStatus.RECONCILED);
    }
    const hdh = await linkOf(HDH.moodleId);
    expect(hdh.pendingEventAt).toBeNull();
    expect(hdh.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(hdh.seenStudentIds).toHaveLength(14);
    expect(hdh.seenActivities.length).toBeGreaterThan(0);
    // Mỗi hạn nộp đã biết → 1 job (scheduler tự bỏ hạn đã qua).
    expect(new Set(dueJobs.map((j) => j.linkId)).size).toBe(2);
    expect(await flushMoodleEvents(TERM, deps)).toBeNull(); // không còn sự kiện chờ
  });

  it('bảng lớp học phần: số đếm Moodle khớp hệ thống, không còn việc cần xử lý', async () => {
    const { sections, todo } = await getMoodleOverview(TERM, client);
    expect(sections.map((s) => [s.sectionCode, s.mode, s.state, s.verdict])).toEqual([
      [HDH.section, 'AUTO', 'OK', 'MATCH'],
      [TTNT.section, 'AUTO', 'OK', 'MATCH'],
    ]);
    expect(sections[0]?.moodle).toEqual(sections[0]?.ewars);
    expect(sections[0]?.ewars).toEqual({ students: 14, sessions: 15, activities: 13 });
    expect(todo.count).toBe(0);
    expect(Object.getPrototypeOf(sections[0])).toBe(Object.prototype);
  });

  it('Moodle báo có thay đổi nhưng dữ liệu vẫn vậy → "không có thay đổi", không tạo đợt nhập', async () => {
    await moodleEvent('\\mod_attendance\\event\\attendance_taken');
    const run = await flushMoodleEvents(TERM, deps);
    expect(run).toMatchObject({ status: 'NO_CHANGE', batchIds: {} });
  });

  it('lịch 10 phút: Moodle không đổi → không tạo lần đồng bộ nào', async () => {
    expect(await pollMoodleCourses(deps)).toEqual([]);
    expect((await linkOf(HDH.moodleId)).lastCheckedAt).toEqual(syncAt);
  });

  it('giảng viên điểm danh 1 sinh viên vắng → sự kiện → tự nạp (lỗi 0%) → cảnh báo ATT-01 vượt ngưỡng', async () => {
    patches = [absentAll(TARGET)];
    const { eventId, result } = await moodleEvent('\\mod_attendance\\event\\attendance_taken');
    expect(result).toEqual({ duplicate: false, queuedTerms: [TERM] });
    const again = await recordMoodleEvent(
      {
        eventId,
        eventName: '\\mod_attendance\\event\\attendance_taken',
        moodleCourseId: HDH.moodleId,
        objectId: 1,
        occurredAt: syncAt,
      },
      syncAt,
      captureFlush,
    );
    expect(again.duplicate).toBe(true); // Moodle gửi lại cùng sự kiện
    const run = await flushMoodleEvents(TERM, deps);
    expect(run?.status).toBe('STAGED');
    expect(Object.keys(run?.batchIds ?? {})).toEqual([HDH.section]); // chỉ khóa HDH đổi
    // So với dữ liệu đang có: chỉ các buổi của đúng em đó đổi sang vắng.
    const changes = run?.stats?.courses[0]?.changes;
    expect(changes).toMatchObject({ first: false, submissions: 0, attempts: 0, grades: 0 });
    expect(changes?.attendance).toBeGreaterThan(5);
    expect(changes?.items).toHaveLength(changes?.attendance ?? 0);
    expect(new Set(changes?.items.map((i) => `${i.studentId} ${i.kind} ${i.after}`))).toEqual(
      new Set([`${TARGET} ATTENDANCE A`]),
    );
    expect(await processAutoBatches(run!)).toEqual(['CONFIRMED']);
    const batch = await batchOf(run?.batchIds[HDH.section]);
    expect(batch.status).toBe(ImportBatchStatus.RECONCILED);
    expect(readSummary(batch.summary).confirmedBy).toBe(MOODLE_SYSTEM_USER_ID);
    // DEMO_MODE vẫn tự đánh giá lô Moodle tự động (lô Chạy tay thì không).
    const autoRun = await requestEvaluationAfterImport(batch, noEnqueue);
    expect(autoRun).not.toBeNull();
    // Chuông: lần đánh giá sau lô Moodle → tiêu đề nêu nguồn + học phần; CVHT lớp có SV học phần đó.
    await notifyEvaluationCompleted(autoRun ?? '', []);
    const bell = await ds
      .getRepository(UpdateNotification)
      .findBy({ evaluationRunId: autoRun ?? '' });
    const advisorBell = bell.find((n) => n.recipientId === HK2_ADVISOR);
    expect(advisorBell?.title).toBe('Moodle: Dữ liệu lớp học phần · Hệ điều hành vừa cập nhật');
    expect(advisorBell?.body).toContain('Lớp TSTB2411: không có thay đổi cảnh báo');
    expect(bell.find((n) => n.recipientId === IMPORT_ACTOR)?.link).toBe(
      `/admin/evaluations/${autoRun}`,
    );
    expect(bell.some((n) => n.recipientId === MOODLE_SYSTEM_USER_ID)).toBe(false);
    await ds.query(`DELETE FROM evaluation_runs WHERE id = $1`, [autoRun]);
    if (getEnv().DEMO_MODE) {
      const manual = { id: batch.id, termId: TERM, summary: { confirmedBy: IMPORT_ACTOR } };
      expect(await requestEvaluationAfterImport(manual, noEnqueue)).toBeNull();
    }
    const evaluationId = await evaluate(TERM, syncAt);
    const att = await ds.getRepository(RuleTrigger).findOneBy({
      evaluationRunId: evaluationId,
      studentId: TARGET,
      ruleCode: 'ATT-01',
    });
    expect(att?.severity).toBe(Severity.CRITICAL);
    // "Vừa diễn ra" → bấm vào thấy đúng em đó, dấu hiệu đổi mức kèm lý do.
    const [latest] = await listMoodleActivity(TERM);
    expect(latest).toMatchObject({ sectionCode: HDH.section, status: 'EVALUATED' });
    const detail = await getMoodleActivity(latest?.runId ?? '', HDH.section);
    expect(detail.students.map((s) => s.studentId)).toEqual([TARGET]);
    const signal = detail.students[0]?.signals.find((x) => x.ruleCode === 'ATT-01');
    expect(signal).toMatchObject({ before: null, after: Severity.CRITICAL, reason: att?.reason });
    const flow = await getMoodleFlow(TERM, '24h');
    expect(flow.events).toBe(2);
    expect(flow.loadedBatches).toBe(3);
    expect(flow.sources.map((x) => [x.source, x.rules.length])).toEqual([
      ['ATTENDANCE', 4],
      ['ACTIVITY', 6],
      ['ACCESS', 3],
      ['COMBINED', 1],
    ]);
    // Lần chạy tay (không có lô) → CVHT nhận vì lớp có cảnh báo mới.
    const mine = await ds
      .getRepository(UpdateNotification)
      .findOneBy({ evaluationRunId: evaluationId, recipientId: HK2_ADVISOR });
    expect(mine?.title).toBe('Admin chạy đánh giá');
    expect(mine?.body).toMatch(/Lớp TSTB2411: \d+ cảnh báo mới/);
    const listed = await listUpdateNotifications(HK2_ADVISOR);
    expect(listed.unread).toBeGreaterThanOrEqual(1);
    expect(Object.getPrototypeOf(listed.items[0])).toBe(Object.prototype);
  });

  it('sửa điểm danh lại như cũ → file giống 1 lô cũ hơn vẫn được nạp (không bị bỏ qua nhầm)', async () => {
    patches = [];
    await moodleEvent('\\mod_attendance\\event\\session_report_updated');
    const run = await flushMoodleEvents(TERM, deps);
    expect(run?.status).toBe('STAGED');
    expect(await processAutoBatches(run!)).toEqual(['CONFIRMED']);
    expect((await batchOf(run?.batchIds[HDH.section])).status).toBe(ImportBatchStatus.RECONCILED);
  });

  it('lô chỉ vào hàng đợi kiểm tra SAU khi lần đồng bộ ghi xong; lô bị sót được lịch dò tự xác nhận', async () => {
    patches = [absentAll('TSTB2411906')]; // chỉ để có dữ liệu mới
    await moodleEvent('\\mod_attendance\\event\\attendance_taken');
    const seenAtEnqueue: boolean[] = [];
    const run = await flushMoodleEvents(TERM, {
      ...deps,
      enqueueImport: async (_step, batchId) => {
        const rows = await ds.query<unknown[]>(
          `SELECT 1 FROM moodle_sync_runs r, jsonb_each_text(r.batch_ids) e WHERE e.value = $1`,
          [batchId],
        );
        seenAtEnqueue.push(rows.length > 0);
      },
    });
    expect(seenAtEnqueue).toEqual([true]); // bước tự xác nhận tìm được lần đồng bộ
    // Worker dừng giữa "kiểm tra" và "tự xác nhận" → lô kẹt chờ; lịch dò gỡ.
    const batchId = run?.batchIds[HDH.section] ?? '';
    await validateImportBatch(batchId);
    expect(await retryAutoConfirm(noEnqueue)).toBe(1);
    // Đã xác nhận nhưng job nạp bị mất (worker dừng) → quá 2 phút, lịch dò đưa lại vào hàng đợi nạp.
    await ds.query(
      `UPDATE import_batches SET summary = jsonb_set(summary, '{confirmedAt}', to_jsonb($2::text)) WHERE id = $1`,
      [batchId, new Date(Date.now() - 3 * 60_000).toISOString()],
    );
    const requeued: string[] = [];
    await retryAutoConfirm((step, id) => {
      requeued.push(`${step}:${id}`);
      return Promise.resolve();
    });
    expect(requeued).toContain(`load:${batchId}`);
    await loadImportBatch(batchId, { retried: false, afterReconciled: noEnqueue });
    expect((await batchOf(batchId)).status).toBe(ImportBatchStatus.RECONCILED);
    patches = [];
  });

  it('ký hiệu điểm danh mới chưa ghép → không tự nạp; ghép xong mới xác nhận được', async () => {
    patches = [newSymbol];
    await moodleEvent('\\mod_attendance\\event\\attendance_taken');
    const run = await flushMoodleEvents(TERM, deps);
    expect(await processAutoBatches(run!)).toEqual(['NEEDS_REVIEW']);
    await expect(confirmMoodleSync(run!.id, IMPORT_ACTOR, noEnqueue)).rejects.toMatchObject({
      code: 'STATUS_MAP_UNCONFIRMED',
    });
    const batchId = run?.batchIds[HDH.section] ?? '';
    await confirmStatusMaps(
      batchId,
      [{ sectionCode: HDH.section, acronym: 'X9', mark: 'E' }],
      IMPORT_ACTOR,
    );
    expect(await autoConfirmMoodleBatch(batchId, noEnqueue)).toBe('CONFIRMED');
    await loadImportBatch(batchId, { retried: false, afterReconciled: noEnqueue });
    patches = [];
  });

  let reviewRun: MoodleSyncRun | null = null;
  it('đợt nhập nhiều lỗi (> 10%) → không tự nạp, "Cần Admin xem"', async () => {
    patches = [wrongYear];
    await moodleEvent('\\mod_attendance\\event\\session_updated');
    reviewRun = await flushMoodleEvents(TERM, deps);
    expect(Object.keys(reviewRun?.batchIds ?? {})).toEqual([HDH.section]);
    expect(await processAutoBatches(reviewRun!)).toEqual(['NEEDS_REVIEW']);
    expect((await listReviewBatches(TERM)).map((b) => [b.runId, b.reason])).toEqual([
      [reviewRun?.id, 'HIGH_ERROR'],
    ]);
  });

  it('bản đọc mới hơn thay bản đang chờ; bản chờ còn sót → chặn xác nhận, lịch dò tự hủy', async () => {
    patches = [];
    await moodleEvent('\\mod_attendance\\event\\session_updated');
    const run = await flushMoodleEvents(TERM, deps);
    const oldBatch = reviewRun?.batchIds[HDH.section] ?? '';
    expect((await batchOf(oldBatch)).status).toBe(ImportBatchStatus.DISCARDED);
    expect(await processAutoBatches(run!)).toEqual(['CONFIRMED']);
    // Bản cũ còn đang kiểm tra đúng lúc bản mới tới nên không bị hủy.
    await ds
      .getRepository(ImportBatch)
      .update({ id: oldBatch }, { status: ImportBatchStatus.STAGED });
    await expect(
      confirmMoodleSync(reviewRun?.id ?? '', IMPORT_ACTOR, noEnqueue),
    ).rejects.toMatchObject({ code: 'SYNC_STALE' });
    await retryAutoConfirm(noEnqueue);
    expect((await batchOf(oldBatch)).status).toBe(ImportBatchStatus.DISCARDED);
  });

  it('lịch 10 phút: sinh viên rời khóa trên Moodle → chỉ kéo khóa đó, liệt kê cho Admin', async () => {
    patches = [unenrol('TSTB2411905')];
    const runs = await pollMoodleCourses(deps);
    expect(runs.map((r) => [r.trigger, r.linkIds])).toEqual([
      ['SCHEDULED', [(await linkOf(HDH.moodleId)).id]],
    ]);
    const hdh = await linkOf(HDH.moodleId);
    expect(hdh.leftStudents.map((s) => s.studentId)).toEqual(['TSTB2411905']);
    expect(hdh.seenStudentIds).not.toContain('TSTB2411905');
    patches = [];
  });

  it('job gom sự kiện bị mất (Redis khởi động lại) → lịch dò vẫn kéo khóa đó, xóa dấu chờ', async () => {
    const ttnt = await linkOf(TTNT.moodleId);
    await ds
      .getRepository(MoodleCourseLink)
      .update({ id: ttnt.id }, { pendingEventAt: new Date(Date.now() - 5 * 60_000) });
    // Worker bị tắt giữa 1 lần đồng bộ (job chạy lại không tạo lại đúng lần đó) → treo RUNNING.
    const [stuck] = await ds.query<{ id: string }[]>(
      `INSERT INTO moodle_sync_runs (term_id, trigger, mode, requested_by, status, created_at)
       VALUES ($1, 'EVENT', 'AUTO', $2, 'RUNNING', now() - interval '20 minutes') RETURNING id`,
      [TERM, MOODLE_SYSTEM_USER_ID],
    );
    const runs = await pollMoodleCourses(deps);
    const interrupted = await ds.query<{ status: string }[]>(
      `SELECT status FROM moodle_sync_runs WHERE id = $1`,
      [stuck?.id],
    );
    expect(interrupted).toEqual([{ status: 'FAILED' }]);
    // Trí tuệ nhân tạo không đổi dữ liệu (dấu vân tay giống) nhưng vẫn được kéo; khóa kia kéo vì 905 vừa ghi danh lại.
    expect(runs.flatMap((r) => r.linkIds ?? [])).toContain(ttnt.id);
    expect((await linkOf(TTNT.moodleId)).pendingEventAt).toBeNull();
  });

  it('job hạn nộp: hạn đã đổi → bỏ qua; hạn đúng → kéo lại khóa + đánh giá dù không có gì mới', async () => {
    const ttnt = await linkOf(TTNT.moodleId);
    const activity = ttnt.seenActivities.find((a) => (a.dues ?? []).length > 0);
    expect(activity).toBeDefined();
    const job = {
      linkId: ttnt.id,
      kind: activity!.kind,
      activityId: activity!.id,
      dueAt: activity!.dues![0],
    };
    expect(await runMoodleDueJob({ ...job, dueAt: job.dueAt + 60 }, deps)).toEqual({
      skipped: 'hạn nộp đã đổi',
    });
    const result = await runMoodleDueJob(job, deps);
    expect(result).toMatchObject({ evaluationRunId: expect.any(String) as string });
  });
});
