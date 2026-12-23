import { describe, expect, it } from 'vitest';
import { DataCompletenessLevel, DataStatus, RuleGroup, Severity } from '@/db/enums';
import { RULES, getRuleDefinition } from '@/modules/rule-engine/evaluator/rules';
import { computeRiskScore } from '@/modules/rule-engine/evaluator/risk-score';
import { sectionQuality } from '@/modules/rule-engine/evaluator/quality';
import { buildSectionFacts } from '@/modules/rule-engine/evaluator/section';
import {
  activity,
  addDays,
  afterSession,
  CONFIG,
  classDays,
  evaluateRules,
  factsOf,
  learningDay,
  marks,
  member,
  ME,
  PEER,
  resource,
  sectionInput,
  TERM_START,
  vn,
  weeklySessions,
  type Scenario,
} from '../../helpers/evaluator-fixtures';

const ASOF = afterSession(10);
const ACTS = Array.from({ length: 4 }, (_, i) =>
  activity(`a${i}`, { dueAt: addDays(vn('2026-01-10', '23:59'), 7 * i) }),
);
/** Đủ 3 nhóm: 10 buổi (vắng 2), 4 bài đến hạn (bỏ 1), nhật ký đủ, em học tới gần đây. */
const FULL: Scenario = {
  asOf: ASOF,
  sessions: 15,
  myMarks: 'PPAPPPPAPP',
  section: {
    activities: ACTS,
    resources: [resource('r0', TERM_START)],
    classLearning: classDays('2026-01-05', '2026-03-31'),
  },
  me: {
    submissions: ACTS.slice(1).map((a) => ({
      activityId: a.activityId,
      submittedAt: addDays(a.dueAt ?? ASOF, -1),
      firstSubmittedAt: null,
    })),
    daily: [learningDay('2026-03-05')],
  },
};

describe('Điểm ưu tiên: 3 nhóm điểm danh · bài · truy cập', () => {
  it('đủ 3 nhóm → FULL, đúng công thức có trọng số', () => {
    const r = computeRiskScore([factsOf(FULL)], CONFIG);
    expect(r.level).toBe(DataCompletenessLevel.FULL);
    expect(r.components.map((c) => [c.group, c.status])).toEqual([
      ['ATTENDANCE', DataStatus.AVAILABLE],
      ['LMS', DataStatus.AVAILABLE],
      ['ENGAGEMENT', DataStatus.AVAILABLE],
    ]);
    // Điểm danh 2/15 ÷ 0,2 · bài 1/4 · truy cập K = 1 buổi (học sau buổi 9, đã qua buổi 10) ÷ 3.
    const expected = 0.4 * (2 / 15 / 0.2) + 0.4 * 0.25 + 0.2 * (1 / 3);
    expect(r.value).toBeCloseTo(expected, 10);
  });

  it('thiếu 1 nhóm (chưa có bài đến hạn) → PARTIAL, chuẩn hóa lại trên 2 nhóm còn lại', () => {
    const r = computeRiskScore(
      [
        factsOf({
          ...FULL,
          section: {
            ...FULL.section,
            activities: ACTS.map((a) => ({ ...a, dueAt: addDays(ASOF, 30) })),
          },
        }),
      ],
      CONFIG,
    );
    expect(r.level).toBe(DataCompletenessLevel.PARTIAL);
    expect(r.value).toBeCloseTo((0.4 * (2 / 15 / 0.2) + 0.2 * (1 / 3)) / 0.6, 10);
  });

  it('thiếu 2 nhóm → PARTIAL; thiếu cả 3 → INSUFFICIENT, giá trị NULL', () => {
    const onlyAttendance = factsOf({
      asOf: ASOF,
      sessions: 15,
      myMarks: 'PPAPPPPAPP',
      section: { coverage: null, activities: ACTS },
    });
    expect(computeRiskScore([onlyAttendance], CONFIG).level).toBe(DataCompletenessLevel.PARTIAL);
    const none = computeRiskScore(
      [
        factsOf({
          asOf: ASOF,
          section: {
            coverage: null,
            activities: ACTS.map((a) => ({ ...a, dueAt: addDays(ASOF, 30) })),
          },
        }),
      ],
      CONFIG,
    );
    expect(none).toMatchObject({ level: DataCompletenessLevel.INSUFFICIENT, value: null });
  });

  it('nhóm không áp dụng (lớp chỉ 1 bài cả kỳ) không làm điểm thành PARTIAL', () => {
    const r = computeRiskScore(
      [factsOf({ ...FULL, section: { ...FULL.section, activities: ACTS.slice(0, 1) } })],
      CONFIG,
    );
    expect(r.components.find((c) => c.group === 'LMS')?.status).toBe(DataStatus.NOT_APPLICABLE);
    expect(r.level).toBe(DataCompletenessLevel.FULL);
  });

  it('học phần đã rút không tính vào điểm', () => {
    const r = computeRiskScore([factsOf({ ...FULL, me: { ...FULL.me, withdrawn: true } })], CONFIG);
    expect(r.level).toBe(DataCompletenessLevel.INSUFFICIENT);
  });
});

describe('Chống rò rỉ thời gian', () => {
  it('thêm dữ liệu phát sinh sau asOf không đổi kết quả tại asOf', () => {
    const before = evaluateRules(FULL);
    const later = addDays(ASOF, 1);
    const withFuture: Scenario = {
      ...FULL,
      sessions: weeklySessions(15),
      // Dấu của buổi 11–15 (tương lai) + dấu ghi muộn của buổi cũ, bài + điểm + tài liệu sau mốc.
      myMarks: 'PPAPPPPAPPAAAAA',
      section: {
        ...FULL.section,
        activities: [...ACTS, activity('late', { dueAt: addDays(ASOF, 7), addedAt: later })],
        resources: [resource('r0', TERM_START), resource('r-late', later)],
        classLearning: classDays('2026-01-05', '2026-04-30'),
      },
      me: {
        ...FULL.me,
        grades: ACTS.map((a) => ({
          activityId: a.activityId,
          score: 0,
          maxScore: 10,
          gradedAt: later,
        })),
        daily: [learningDay('2026-03-05'), learningDay(dateOf(later))],
        views: [{ resourceId: 'r0', firstViewedAt: later }],
      },
    };
    const after = evaluateRules(withFuture);
    expect(after.triggers).toEqual(before.triggers);
    expect(after.riskScore).toEqual(before.riskScore);
  });

  it('dấu điểm danh ghi sau asOf chưa thấy: buổi đó còn chờ / bỏ sót', () => {
    const sessions = weeklySessions(3);
    const lateMarks = marks(ME, sessions, 'PPA').map((m, i) =>
      i === 2 ? { ...m, recordedAt: addDays(ASOF, 1) } : m,
    );
    const peerLate = marks(PEER, sessions, 'PPP').map((m, i) =>
      i === 2 ? { ...m, recordedAt: addDays(ASOF, 1) } : m,
    );
    const f = factsOf({
      asOf: afterSession(3),
      sessions,
      section: { marks: [...lateMarks, ...peerLate] },
    });
    expect(f.attendance.held).toHaveLength(2);
    expect(f.attendance.untaken).toBe(1);
  });
});

describe('Kiểm tra chất lượng dữ liệu theo lớp học phần', () => {
  const quality = (over: Parameters<typeof sectionInput>[0], asOf = ASOF) =>
    sectionQuality(buildSectionFacts(sectionInput(over), asOf, CONFIG), CONFIG);

  it('buổi bỏ sót, buổi nghi lỗi, điểm danh quá hạn', () => {
    const sessions = weeklySessions(10);
    const codes = quality({
      sessions,
      marks: [...marks(ME, sessions, 'PPPPPPAA'), ...marks(PEER, sessions, 'PPPPPPAA')],
    }).map((w) => [w.code, w.count]);
    expect(codes).toEqual(
      expect.arrayContaining([
        ['SESSION_UNTAKEN', 2],
        ['SESSION_SUSPECT', 2],
        ['ATTENDANCE_STALE', 4],
      ]),
    );
  });

  it('buổi cả lớp không học, lịch tạo muộn, buổi dài không đều', () => {
    const sessions = weeklySessions(4).map((s, i) =>
      i === 3 ? { ...s, durationMinutes: 100, sourceCreatedAt: addDays(TERM_START, 20) } : s,
    );
    const warnings = quality(
      {
        sessions,
        marks: [...marks(ME, sessions, 'PPPP'), ...marks(PEER, sessions, 'PPPP')],
        classLearning: classDays('2026-01-06', '2026-01-12'),
      },
      afterSession(4),
    );
    const byCode = new Map(warnings.map((w) => [w.code, w]));
    expect(byCode.get('CLASS_NO_LEARNING')?.count).toBe(3);
    expect(byCode.get('SCHEDULE_GREW')?.count).toBe(1);
    expect(byCode.get('UNEVEN_DURATION')?.count).toBe(2);
    expect(byCode.get('CLASS_NO_LEARNING')?.message).toMatch(/^3 buổi cả lớp/);
  });

  it('ít bài, bài không hạn, điểm không rõ lúc chấm / thiếu điểm tối đa, hạn riêng không có lúc cấp', () => {
    const warnings = quality({
      activities: [activity('only')],
      quality: { gradeTimeUnknown: 2, overrideTimeUnknown: 1, maxScoreMissing: 3 },
    });
    expect(warnings.map((w) => [w.code, w.count])).toEqual([
      ['FEW_ACTIVITIES', 1],
      ['NO_DUE_DATE', 1],
      ['GRADE_TIME_UNKNOWN', 2],
      ['OVERRIDE_TIME_UNKNOWN', 1],
      ['MAX_SCORE_MISSING', 3],
    ]);
    expect(warnings.every((w) => w.courseId === 'TSTV3' && w.sectionCode === 'TSTV301')).toBe(true);
  });

  it('bài đã đến hạn mà không ai nộp → bài nghi lỗi (bài chưa đến hạn không tính)', () => {
    const submittedAll = ACTS.slice(1).map((a) => ({
      activityId: a.activityId,
      submittedAt: addDays(a.dueAt ?? ASOF, -1),
    }));
    const warnings = quality({
      activities: [...ACTS, activity('later', { dueAt: addDays(ASOF, 3) })],
      members: [member(ME), member(PEER, { submissions: submittedAll })],
    });
    expect(warnings.find((w) => w.code === 'ACTIVITY_SUSPECT')?.count).toBe(1);
  });

  it('dữ liệu sạch → không có cảnh báo chất lượng', () => {
    const sessions = weeklySessions(4);
    const submittedAll = ACTS.map((a) => ({
      activityId: a.activityId,
      submittedAt: addDays(a.dueAt ?? ASOF, -1),
    }));
    expect(
      quality(
        {
          sessions,
          marks: [...marks(ME, sessions, 'PPPP'), ...marks(PEER, sessions, 'PPPP')],
          activities: ACTS,
          members: [member(ME), member(PEER, { submissions: submittedAll })],
          classLearning: classDays('2026-01-05', '2026-03-31'),
        },
        afterSession(4),
      ),
    ).toEqual([]);
  });
});

describe('Registry luật', () => {
  it('đúng 14 luật, mã không trùng, COMB-01 là luật tổng hợp duy nhất', () => {
    const codes = RULES.map((r) => r.meta.ruleCode);
    expect(codes).toEqual([
      'ATT-01',
      'ATT-03',
      'ATT-04',
      'ATT-05',
      'LMS-02',
      'LMS-04',
      'LMS-05',
      'LMS-06',
      'LMS-07',
      'LMS-08',
      'ENG-01',
      'ENG-02',
      'ENG-03',
      'COMB-01',
    ]);
    expect(RULES.filter((r) => r.stage === 'COMBINED').map((r) => r.meta.ruleCode)).toEqual([
      'COMB-01',
    ]);
    expect(getRuleDefinition('ACA-01')).toBeUndefined();
  });

  it('luật ENG-* thuộc nhóm truy cập; ngưỡng mặc định hợp lệ; mức cao nhất không vượt Cao trừ ATT-01', () => {
    for (const rule of RULES) {
      expect(
        rule.conditionSchema.safeParse(rule.defaultCondition).success,
        rule.meta.ruleCode,
      ).toBe(true);
      if (rule.meta.ruleCode.startsWith('ENG-'))
        expect(rule.meta.ruleGroup).toBe(RuleGroup.ENGAGEMENT);
      const top = rule.maxSeverity(rule.defaultCondition);
      if (rule.meta.ruleCode !== 'ATT-01')
        expect(top, rule.meta.ruleCode).not.toBe(Severity.CRITICAL);
    }
  });
});

describe('Engine', () => {
  it('chỉ chạy luật có phiên bản ACTIVE và học phần được chọn', () => {
    expect(evaluateRules(FULL, ['ATT-03']).triggers).toEqual([]);
    const ev = evaluateRules({ ...FULL, myMarks: 'PAAPPPPAPP' }, ['ATT-01']);
    expect(ev.triggers.map((t) => [t.ruleCode, t.scopeId, t.ruleVersionId])).toEqual([
      ['ATT-01', 'TSTV3', 'v-ATT-01'],
    ]);
  });
});

function dateOf(d: Date): string {
  return new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}
