import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type DataSource } from 'typeorm';
import { closeDataSource, getDataSource } from '@/db/data-source';
import { AdministrativeClass } from '@/db/entities/administrative-class.entity';
import { EvaluationRun } from '@/db/entities/evaluation-run.entity';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { Term } from '@/db/entities/term.entity';
import { User } from '@/db/entities/user.entity';
import { EvaluationRunStatus, EvaluationTrigger, UserAccountStatus, UserRole } from '@/db/enums';
import { REPLAY_SYSTEM_USER_ID } from '@/lib/system-accounts';
import { replayWeek } from '@/modules/data-import/replay/weeks';
import {
  createImportBatch,
  getRollbackEligibility,
} from '@/modules/data-import/services/import-batch.service';
import {
  countReplayData,
  resetReplayTerm,
} from '@/modules/data-import/services/replay-reset.service';
import { runReplayWeek } from '@/modules/data-import/services/replay.service';
import { getStudentProfile } from '@/modules/alerts/services/student-profile.service';
import {
  DATASET_FILE_KEYS,
  type DatasetTables,
  toCsv,
} from '@/modules/data-import/teacher-files/dataset-files';
import { mergeTeacherFiles } from '@/modules/data-import/teacher-files/merge';
import { readTeacherFiles } from '@/modules/data-import/teacher-files/read-files';
import {
  requestAutoEvaluation,
  requestEvaluation,
} from '@/modules/rule-engine/services/evaluation-run.service';
import { getRuleDefinitionV3 } from '@/modules/rule-engine/evaluator/v3/rules';
import { cleanupDemo, vn } from '../helpers/demo-setup';
import {
  confirmAndLoad,
  IMPORT_ACTOR,
  noEnqueue,
  uploadAndValidate,
  useMemoryStorage,
} from '../helpers/import-helpers';
import { ORACLE_RULES, oracleHits } from '../helpers/v3-oracle';

/**
 * Phase 16 — lệnh chạy lại theo tuần trên bộ dữ liệu ghép từ khóa diễn tập (`tests/fixtures/ghep-4-file`,
 * buổi đầu 10/09/2025). DoD (docs/rules/12): sau tuần k DB của học kỳ chạy lại KHÔNG có dòng phát sinh
 * sau asOf tuần k; chạy lại cùng tuần không tạo cảnh báo / thông báo trùng. Mã thử: MSSV TSTN25xxx,
 * lớp học phần TSTNCKH01, học kỳ chạy lại TSTCL1_25 (bắt đầu thứ Hai 25/08/2025).
 */
let ds: DataSource;
const TERM = 'TSTCL1_25';
const SECTION = 'TSTNCKH01';
const CLASS = 'TSTN2511';
const ADVISOR = 'TSTGVCL01';
const DIR = 'tests/fixtures/ghep-4-file';
const START = vn('2025-08-25');
/** 25/08/2025 → 15/01/2026 = 21 tuần học. */
const WEEKS = 21;
let tables: DatasetTables;
const emailIds: string[] = [];
const notify = (ids: readonly string[]) => {
  emailIds.push(...ids);
  return Promise.resolve();
};

const toTest = (text: string) => text.replace(/NCKH25(\d{3})/g, 'TSTN25$1');

function studentsCsv(): string {
  const ids = tables['ghi-danh'].map((r) => r.mssv ?? '');
  const lines = ids.map(
    (id) => `${id},Sinh viên thử ${id},${id.toLowerCase()}@student.ctuet.edu.vn,${CLASS},ACTIVE`,
  );
  return ['mssv,ho_ten,email,ma_lop_sinh_hoat,trang_thai_hoc_vu', ...lines].join('\n');
}

async function count(sql: string, params: unknown[] = [TERM]): Promise<number> {
  const [row] = await ds.query<{ n: string }[]>(`SELECT COUNT(*) AS n FROM ${sql}`, params);
  return Number(row?.n ?? 0);
}

const ENROLLED = `enrollment_id IN (SELECT enrollment_id FROM enrollments WHERE term_id = $1)`;

/** Dòng của học kỳ chạy lại phát sinh SAU mốc, theo đúng cột thời điểm của bảng cắt (`12`). */
async function rowsAfter(asOf: Date): Promise<Record<string, number>> {
  const p = [TERM, asOf];
  return {
    attendance: await count(
      `session_attendances sa JOIN class_sessions cs ON cs.id = sa.session_id
       WHERE cs.term_id = $1 AND (cs.start_at > $2 OR sa.recorded_at > $2)`,
      p,
    ),
    attempts: await count(
      `lms_quiz_attempts WHERE ${ENROLLED} AND (started_at > $2 OR submitted_at > $2)`,
      p,
    ),
    submissions: await count(
      `lms_assignment_submissions WHERE ${ENROLLED} AND (submitted_at > $2 OR first_submitted_at > $2)`,
      p,
    ),
    grades: await count(
      `lms_grades WHERE ${ENROLLED} AND (graded_at IS NULL OR graded_at > $2)`,
      p,
    ),
    activities: await count(`lms_activities WHERE term_id = $1 AND added_at > $2`, p),
    resources: await count(`learning_resources WHERE term_id = $1 AND posted_at > $2`, p),
    views: await count(`resource_views WHERE ${ENROLLED} AND first_viewed_at > $2`, p),
    days: await count(
      `daily_activities WHERE ${ENROLLED} AND activity_date > ($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`,
      p,
    ),
    enrollments: await count(`enrollments WHERE term_id = $1 AND enrolled_at > $2`, p),
  };
}

const zeros = (r: Record<string, number>) => Object.fromEntries(Object.keys(r).map((k) => [k, 0]));

async function termCounts() {
  return {
    batches: await count('import_batches WHERE term_id = $1'),
    runs: await count('evaluation_runs WHERE term_id = $1'),
    alerts: await count('alerts WHERE term_id = $1'),
    notifications: await count(
      'notifications WHERE alert_id IN (SELECT alert_id FROM alerts WHERE term_id = $1)',
    ),
    triggers: await count('rule_triggers WHERE term_id = $1'),
    attendance: await count(`session_attendances WHERE ${ENROLLED}`),
  };
}

const run = (week: number) => runReplayWeek({ termId: TERM, week, tables, notify });

/**
 * Phase 17: học kỳ chạy lại đánh giá bằng bộ luật 3 — chỉ phiên bản `V3`, điểm ưu tiên 3 nhóm
 * (điểm danh · bài · truy cập), kiểm tra chất lượng theo lớp học phần. Bài theo nhóm không còn bị
 * tính "không nộp" cho cả lớp (bộ 2 báo `LMS-03` cho mọi em).
 */
async function expectRuleSetV3(last: EvaluationRun | undefined) {
  const sets = await ds.query<{ rule_set: string; rule_code: string }[]>(
    `SELECT DISTINCT v.rule_set, t.rule_code FROM rule_triggers t
       JOIN rule_versions v ON v.id = t.rule_version_id WHERE t.term_id = $1`,
    [TERM],
  );
  expect(new Set(sets.map((r) => r.rule_set))).toEqual(new Set(['V3']));
  expect(sets.map((r) => r.rule_code)).toContain('ATT-01');
  expect(sets.map((r) => r.rule_code)).not.toContain('LMS-03');
  const config = await ds.query<{ rule_set: string; rule_code: string }[]>(
    `SELECT DISTINCT v.rule_set, v.rule_code FROM risk_score_logs r
       JOIN rule_versions v ON v.id = r.rule_version_id WHERE r.evaluation_run_id = $1`,
    [last?.id],
  );
  expect(config).toEqual([{ rule_set: 'V3', rule_code: 'RISK-SCORE' }]);
  const groups = await ds.query<{ grp: string }[]>(
    `SELECT DISTINCT c->>'group' AS grp FROM risk_score_logs r,
       jsonb_array_elements(r.components_used) c WHERE r.evaluation_run_id = $1 ORDER BY 1`,
    [last?.id],
  );
  expect(groups.map((g) => g.grp)).toEqual(['ATTENDANCE', 'ENGAGEMENT', 'LMS']);
  expect(last?.dataWarnings?.every((w) => w.sectionCode === SECTION)).toBe(true);
  await expectProfileMatchesAtt01();
}

/** Hồ sơ sinh viên ở học kỳ chạy lại: số buổi vắng khớp lý do ATT-01 (cùng phép tính, cùng mốc). */
async function expectProfileMatchesAtt01() {
  const [hit] = await ds.query<{ student_id: string; reason: string }[]>(
    `SELECT t.student_id, t.reason FROM rule_triggers t
       JOIN evaluation_runs r ON r.id = t.evaluation_run_id
      WHERE t.term_id = $1 AND t.rule_code = 'ATT-01'
      ORDER BY r.as_of DESC, t.student_id LIMIT 1`,
    [TERM],
  );
  const profile = await getStudentProfile(hit.student_id, TERM);
  expect(profile?.replay?.week).toBe(WEEKS);
  const course = profile?.courses.find((c) => c.v3);
  const a = course?.v3?.attendance;
  expect(hit.reason).toContain(`Vắng ${a?.absent}/${a?.total} buổi`);
  expect(course?.v3?.lms.due).toBeGreaterThan(0);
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
  const merged = mergeTeacherFiles(input, { sectionCode: SECTION, termCode: 'HK1_2025' });
  tables = Object.fromEntries(
    DATASET_FILE_KEYS.map((k) => [
      k,
      merged.tables[k].map((r) =>
        Object.fromEntries(Object.entries(r).map(([c, v]) => [c, toTest(v)])),
      ),
    ]),
  ) as DatasetTables;
  await ds.getRepository(User).insert({
    userId: ADVISOR,
    fullName: 'Cố vấn thử chạy lại',
    email: 'tstgvcl01@ctuet.edu.vn',
    role: UserRole.ADVISOR,
    accountStatus: UserAccountStatus.ACTIVE,
    authUserId: null,
  });
  await ds.getRepository(AdministrativeClass).insert({
    classId: CLASS,
    className: `Lớp thử ${CLASS}`,
    departmentId: 'K.CNTT',
    cohortYear: '2025',
    advisorId: ADVISOR,
  });
  await ds.getRepository(Term).insert({
    termId: TERM,
    termName: `Học kỳ thử chạy lại ${TERM}`,
    academicYear: '2025-2026',
    startDate: START,
    endDate: vn('2026-01-15', '23:59:59'),
    isCurrent: false,
    isReplay: true,
  });
  const students = await uploadAndValidate(ds, 'tst-chay-lai-sinh-vien.csv', studentsCsv());
  await confirmAndLoad(ds, students.id);
}, 180_000);

afterAll(async () => {
  if (await ds.getRepository(Term).existsBy({ termId: TERM })) await resetReplayTerm(TERM);
  await cleanupDemo(ds);
  await closeDataSource();
});

describe('Lệnh chạy lại theo tuần (Phase 16)', () => {
  it('tuần 1 → hết học kỳ (21 tuần): mỗi tuần 1 lần đánh giá, DB không có dòng sau mốc', async () => {
    const attendance: number[] = [];
    for (let week = 1; week <= WEEKS; week += 1) {
      const result = await run(week);
      const { asOf } = replayWeek(START, week);
      expect(result.asOf).toEqual(asOf);
      const after = await rowsAfter(asOf);
      expect(after, `tuần ${week}`).toEqual(zeros(after));
      attendance.push((await termCounts()).attendance);
    }
    // Buổi đầu 10/09 (tuần 3): tuần 1–2 chưa có điểm danh, sau đó tăng dần, hết kỳ = đủ 997 dòng
    // như khi nạp cả bộ (merge-teacher-files.test.ts).
    expect(attendance.slice(0, 3)).toEqual([0, 0, attendance[2]]);
    expect(attendance[2]).toBeGreaterThan(0);
    expect(attendance[3]).toBeGreaterThan(attendance[2] ?? 0);
    expect(attendance.at(-1)).toBe(997);
    const runs = await ds.getRepository(EvaluationRun).find({
      where: { termId: TERM },
      order: { replayWeek: 'ASC' },
    });
    const weeks = Array.from({ length: WEEKS }, (_, i) => i + 1);
    expect(runs.map((r) => [r.replayWeek, r.trigger, r.status, r.triggeredBy])).toEqual(
      weeks.map((w) => [
        w,
        EvaluationTrigger.REPLAY_WEEK,
        EvaluationRunStatus.COMPLETED,
        REPLAY_SYSTEM_USER_ID,
      ]),
    );
    expect(runs.map((r) => r.asOf)).toEqual(weeks.map((w) => replayWeek(START, w).asOf));
    expect((await ds.getRepository(Term).findOneByOrFail({ termId: TERM })).replayWeek).toBe(WEEKS);
    const batches = await ds.getRepository(ImportBatch).findBy({ termId: TERM });
    expect(batches.every((b) => b.performedBy === REPLAY_SYSTEM_USER_ID)).toBe(true);
    // Cảnh báo thật xuất hiện dần — có thông báo cho Cố vấn.
    const counts = await termCounts();
    expect(counts.alerts).toBeGreaterThan(0);
    expect(counts.notifications).toBeGreaterThan(0);
    await expectRuleSetV3(runs.at(-1));
  }, 300_000);

  it('đối chiếu độc lập (Phase 17): ATT-01/04/05, LMS-05/06 tính thẳng từ bộ dữ liệu khớp DB', async () => {
    // Phép tính độc lập giả định ngưỡng mặc định — DB phải đang áp dụng đúng ngưỡng đó.
    const active = await ds.query<{ rule_code: string; condition: unknown }[]>(
      `SELECT rule_code, condition FROM rule_versions
        WHERE rule_set = 'V3' AND status = 'ACTIVE' AND rule_code = ANY($1)`,
      [[...ORACLE_RULES]],
    );
    expect(active).toHaveLength(ORACLE_RULES.length);
    for (const v of active) {
      const rule = getRuleDefinitionV3(v.rule_code);
      expect(rule?.conditionSchema.parse(v.condition), v.rule_code).toEqual(rule?.defaultCondition);
    }
    const key = (h: { studentId: string; ruleCode: string; severity: string }) =>
      `${h.studentId}|${h.ruleCode}|${h.severity}`;
    for (const week of [6, 10, 15, 21]) {
      const { asOf } = replayWeek(START, week);
      const expected = oracleHits(tables, asOf);
      const actual = await ds.query<
        { studentId: string; ruleCode: string; severity: string; reason: string }[]
      >(
        `SELECT t.student_id AS "studentId", t.rule_code AS "ruleCode", t.severity, t.reason
           FROM rule_triggers t JOIN evaluation_runs r ON r.id = t.evaluation_run_id
          WHERE r.term_id = $1 AND r.replay_week = $2 AND t.rule_code = ANY($3)`,
        [TERM, week, [...ORACLE_RULES]],
      );
      expect(actual.map(key).sort(), `tuần ${week}`).toEqual(expected.map(key).sort());
      // Lý do ATT-01 ghi đúng số buổi vắng / tổng số buổi tính độc lập.
      for (const hit of expected.filter((h) => h.ruleCode === 'ATT-01')) {
        const row = actual.find((a) => a.studentId === hit.studentId && a.ruleCode === 'ATT-01');
        expect(row?.reason, `${hit.studentId} tuần ${week}`).toContain(`Vắng ${hit.detail} buổi`);
      }
      if (week === 21) {
        expect(expected.some((h) => h.ruleCode === 'ATT-01' && h.severity === 'CRITICAL')).toBe(
          true,
        );
        expect(expected.some((h) => h.ruleCode === 'LMS-05')).toBe(true);
      }
    }
  }, 60_000);

  it('chạy lại tuần cuối: không thêm đợt nhập, lần chạy, cảnh báo, thông báo', async () => {
    const before = await termCounts();
    const emailsBefore = new Set(emailIds);
    const result = await run(WEEKS);
    expect(result.batches.every((b) => b.unchanged)).toBe(true);
    expect(await termCounts()).toEqual(before);
    expect(emailIds.every((id) => emailsBefore.has(id))).toBe(true);
    expect(result.summary.alertsCreated).toBe(0);
  }, 120_000);

  it('lùi tuần / quá tuần cuối bị từ chối', async () => {
    await expect(run(4)).rejects.toThrow(/làm lại từ đầu/);
    await expect(run(WEEKS + 1)).rejects.toThrow(/chỉ có 21 tuần/);
  });

  it('đường khác bị chặn trên học kỳ chạy lại: nhập tay, Admin chạy đánh giá, hoàn tác', async () => {
    const files = DATASET_FILE_KEYS.map((key) => ({
      fileName: `tst-${key}.csv`,
      data: Buffer.from(toCsv(key, tables[key]), 'utf8'),
    }));
    await expect(
      createImportBatch(
        { dataType: 'COURSE_DATASET', termId: TERM, parentBatchId: null, files },
        IMPORT_ACTOR,
        noEnqueue,
      ),
    ).rejects.toMatchObject({ code: 'TERM_REPLAY' });
    await expect(
      requestEvaluation(
        {
          termId: TERM,
          courseId: null,
          trigger: EvaluationTrigger.MANUAL,
          asOf: new Date(),
          actorId: IMPORT_ACTOR,
          importBatchId: null,
        },
        noEnqueue,
      ),
    ).rejects.toMatchObject({ code: 'TERM_REPLAY' });
    expect(await requestAutoEvaluation({ id: 'x', termId: TERM }, noEnqueue)).toBeNull();
    const batch = await ds.getRepository(ImportBatch).findOneOrFail({ where: { termId: TERM } });
    expect(await getRollbackEligibility(batch)).toMatchObject({ allowed: false });
  });

  it('làm lại từ đầu: xóa sạch dữ liệu của học kỳ chạy lại, chạy lại được từ tuần 1', async () => {
    expect(Object.keys(await countReplayData(TERM))).toEqual(
      expect.arrayContaining(['import_batches', 'evaluation_runs', 'enrollments']),
    );
    await resetReplayTerm(TERM);
    expect(await countReplayData(TERM)).toEqual({});
    const term = await ds.getRepository(Term).findOneByOrFail({ termId: TERM });
    expect(term.replayWeek).toBeNull();
    await expect(run(3)).rejects.toThrow(/Chạy tuần 1 trước/);
    await run(1);
    expect((await ds.getRepository(Term).findOneByOrFail({ termId: TERM })).replayWeek).toBe(1);
  }, 120_000);

  it('học kỳ thường: làm lại từ đầu, chạy lại theo tuần bị từ chối', async () => {
    await ds.getRepository(Term).insert({
      termId: 'TSTHK9_25',
      termName: 'Học kỳ thử thường',
      academicYear: '2025-2026',
      startDate: START,
      endDate: vn('2026-01-15', '23:59:59'),
      isCurrent: false,
    });
    await expect(resetReplayTerm('TSTHK9_25')).rejects.toThrow(/học kỳ thường/);
    await expect(runReplayWeek({ termId: 'TSTHK9_25', week: 1, tables, notify })).rejects.toThrow(
      /học kỳ thường/,
    );
  });
});
