import { AttendanceMark, LmsActivityType } from '@/db/enums';
import { type StudentEvaluation } from '@/modules/rule-engine/evaluator/engine';
import { type ActiveRule } from '@/modules/rule-engine/evaluator/types';
import {
  DEFAULT_RISK_SCORE_CONFIG_V3,
  type RiskScoreConfigV3,
} from '@/modules/rule-engine/evaluator/v3/config';
import { evaluateStudentV3 } from '@/modules/rule-engine/evaluator/v3/engine';
import { buildEnrollmentFactsV3 } from '@/modules/rule-engine/evaluator/v3/facts';
import { RULES_V3 } from '@/modules/rule-engine/evaluator/v3/rules';
import { buildSectionFacts } from '@/modules/rule-engine/evaluator/v3/section';
import {
  type ActivityInput,
  type AttemptInput,
  type EnrollmentFactsV3,
  type EnrollmentInputV3,
  type MarkInput,
  type ResourceInput,
  type SectionFacts,
  type SectionInput,
  type SectionMemberInput,
  type SessionInput,
} from '@/modules/rule-engine/evaluator/v3/types';

/**
 * Dựng dữ liệu thử cho evaluator bộ luật 3 (docs/rules/08 bản 3). Học kỳ bắt đầu thứ Hai
 * 05/01/2026; mỗi tuần 1 buổi sáng thứ Ba 07:00, dài 150 phút. Em đang xét = `ME`, bạn cùng lớp =
 * `PEER` (luôn có mặt nếu không ghi khác — để buổi không bị coi là nghi lỗi).
 */
export const TERM_START = new Date('2026-01-05T00:00:00+07:00');
export const DAY_MS = 24 * 3600 * 1000;
export const ME = 'E-me';
export const PEER = 'E-peer';
export const CONFIG: RiskScoreConfigV3 = DEFAULT_RISK_SCORE_CONFIG_V3;

export const vn = (date: string, time = '07:00') => new Date(`${date}T${time}:00+07:00`);
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY_MS);
export const addHours = (d: Date, n: number) => new Date(d.getTime() + n * 3600 * 1000);
export const dateKey = (d: Date) =>
  new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);

/** Giờ bắt đầu buổi thứ k (k từ 1). */
export const sessionStart = (k: number) => addDays(vn('2026-01-06'), 7 * (k - 1));
/** Thứ Sáu sau buổi k — đã qua 48 giờ chờ điểm danh, buổi k+1 chưa học. */
export const afterSession = (k: number) => addDays(sessionStart(k), 3);

export function weeklySessions(n: number, over: Partial<SessionInput> = {}): SessionInput[] {
  return Array.from({ length: n }, (_, i) => ({
    sessionId: `s${i + 1}`,
    sessionKey: `S${String(i + 1).padStart(2, '0')}`,
    startAt: sessionStart(i + 1),
    durationMinutes: 150,
    groupId: null,
    sourceCreatedAt: null,
    ...over,
  }));
}

/** Dấu điểm danh theo chuỗi `P` `L` `E` `A`; `.` = không có dấu ở buổi đó. */
export function marks(
  enrollmentId: string,
  sessions: readonly SessionInput[],
  pattern: string,
): MarkInput[] {
  return sessions.flatMap((s, i) => {
    const c = pattern[i];
    if (!c || c === '.') return [];
    return [{ enrollmentId, sessionId: s.sessionId, mark: c as AttendanceMark, recordedAt: null }];
  });
}

export function activity(id: string, over: Partial<ActivityInput> = {}): ActivityInput {
  return {
    activityId: id,
    activityKey: id,
    activityType: LmsActivityType.ASSIGNMENT,
    name: `Bài ${id}`,
    dueAt: null,
    opensAt: null,
    addedAt: null,
    maxScore: 10,
    restricted: false,
    groupIds: [],
    enrollmentIds: [],
    groupOverrides: [],
    ...over,
  };
}

export function resource(
  id: string,
  postedAt: Date,
  over: Partial<ResourceInput> = {},
): ResourceInput {
  return {
    resourceId: id,
    name: `Tài liệu ${id}`,
    postedAt,
    restricted: false,
    groupIds: [],
    enrollmentIds: [],
    ...over,
  };
}

export function member(
  enrollmentId: string,
  over: Partial<SectionMemberInput> = {},
): SectionMemberInput {
  return {
    enrollmentId,
    withdrawn: false,
    enrolledAt: null,
    groupIds: [],
    attempts: [],
    submissions: [],
    ...over,
  };
}

export function sectionInput(over: Partial<SectionInput> = {}): SectionInput {
  return {
    termId: 'TSTCL3_26',
    courseId: 'TSTV3',
    courseName: 'Học phần thử',
    sectionCode: 'TSTV301',
    termStart: TERM_START,
    sessions: [],
    marks: [],
    activities: [],
    resources: [],
    members: [member(ME), member(PEER)],
    coverage: { logUntil: vn('2026-12-31'), plannedActivityCount: null },
    quality: { gradeTimeUnknown: 0, overrideTimeUnknown: 0, maxScoreMissing: 0 },
    classLearning: [],
    ...over,
  };
}

export function enrollment(
  section: SectionFacts | null,
  over: Partial<EnrollmentInputV3> = {},
): EnrollmentInputV3 {
  return {
    enrollmentId: ME,
    courseId: 'TSTV3',
    courseName: 'Học phần thử',
    withdrawn: false,
    enrolledAt: null,
    groupIds: [],
    section,
    attempts: [],
    submissions: [],
    grades: [],
    personalOverrides: [],
    views: [],
    daily: [],
    ...over,
  };
}

/** Phiên bản ACTIVE giả cho mọi luật bộ 3 (hoặc chỉ `only`), ngưỡng mặc định trừ khi ghi đè. */
export function activeRules(
  only?: readonly string[],
  conditions: Record<string, unknown> = {},
): Map<string, ActiveRule> {
  return new Map(
    RULES_V3.filter((r) => !only || only.includes(r.meta.ruleCode)).map((r) => [
      r.meta.ruleCode,
      {
        ruleVersionId: `v-${r.meta.ruleCode}`,
        condition: conditions[r.meta.ruleCode] ?? r.defaultCondition,
      },
    ]),
  );
}

export interface ScenarioV3 {
  asOf: Date;
  /** Số buổi hằng tuần (mặc định 0) hoặc danh sách buổi. */
  sessions?: number | SessionInput[];
  /** Dấu của em; dấu của bạn mặc định `P` mọi buổi. */
  myMarks?: string;
  peerMarks?: string;
  section?: Partial<SectionInput>;
  me?: Partial<EnrollmentInputV3>;
  config?: RiskScoreConfigV3;
  /**
   * Bạn cùng lớp nộp mọi bài nộp (mặc định có — để bài em bỏ không bị coi là bài nghi lỗi, cùng lý
   * do bạn luôn có mặt). `false` = bạn không nộp gì.
   */
  peerSubmits?: boolean;
}

/** Lần nộp của bạn cùng lớp: mọi nộp bài, 1 giờ trước hạn (bài không hạn: đầu học kỳ). */
function peerSubmissions(activities: readonly ActivityInput[]): SectionMemberInput['submissions'] {
  return activities
    .filter((a) => a.activityType === LmsActivityType.ASSIGNMENT)
    .map((a) => ({
      activityId: a.activityId,
      submittedAt: a.dueAt ? new Date(a.dueAt.getTime() - 3600 * 1000) : TERM_START,
    }));
}

function buildSection(s: ScenarioV3): SectionFacts {
  const sessions = typeof s.sessions === 'number' ? weeklySessions(s.sessions) : (s.sessions ?? []);
  const peer = s.peerMarks ?? 'P'.repeat(sessions.length);
  const base = sectionInput({
    sessions,
    marks: [...marks(ME, sessions, s.myMarks ?? ''), ...marks(PEER, sessions, peer)],
    ...s.section,
  });
  // Lượt làm trắc nghiệm / lần nộp của em cũng là của 1 thành viên lớp (hạn suy ra, trung vị thời
  // gian làm, bài nghi lỗi).
  const mySubmissions = (s.me?.submissions ?? []).flatMap((x) => {
    const at = x.firstSubmittedAt ?? x.submittedAt;
    return at ? [{ activityId: x.activityId, submittedAt: at }] : [];
  });
  const members = base.members.map((m) => {
    if (m.enrollmentId === ME) {
      return { ...m, attempts: s.me?.attempts ?? m.attempts, submissions: mySubmissions };
    }
    if (m.enrollmentId === PEER && s.peerSubmits !== false && m.submissions.length === 0) {
      return { ...m, submissions: peerSubmissions(base.activities) };
    }
    return m;
  });
  return buildSectionFacts({ ...base, members }, s.asOf, s.config ?? CONFIG);
}

export function factsOf(s: ScenarioV3): EnrollmentFactsV3 {
  return buildEnrollmentFactsV3(enrollment(buildSection(s), s.me), s.asOf, s.config ?? CONFIG);
}

/** Đánh giá em `ME` theo bộ luật 3 với các luật `only` (mặc định đủ 14 luật). */
export function evaluateV3(
  s: ScenarioV3,
  only?: readonly string[],
  conditions?: Record<string, unknown>,
): StudentEvaluation {
  return evaluateStudentV3(
    {
      studentId: 'TSTV3001',
      termId: 'TSTCL3_26',
      enrollments: [enrollment(buildSection(s), s.me)],
    },
    { asOf: s.asOf, activeRules: activeRules(only, conditions), config: s.config ?? CONFIG },
  );
}

export const hitOf = (ev: StudentEvaluation, ruleCode: string) =>
  ev.triggers.find((t) => t.ruleCode === ruleCode) ?? null;

/** Lượt làm trắc nghiệm đã nộp, làm trong `seconds` giây. */
export function attempt(activityId: string, startedAt: Date, seconds: number): AttemptInput {
  return {
    activityId,
    attemptNumber: 1,
    startedAt,
    submittedAt: new Date(startedAt.getTime() + seconds * 1000),
  };
}

/** Ngày có thao tác học của lớp — mỗi ngày từ `from` tới `to` (bao gồm). */
export function classDays(from: string, to: string): SectionInput['classLearning'] {
  const out: { activityDate: string; firstLearningAt: Date | null }[] = [];
  for (let d = vn(from, '00:00'); d <= vn(to, '00:00'); d = addDays(d, 1)) {
    out.push({ activityDate: dateKey(d), firstLearningAt: null });
  }
  return out;
}

/** 1 ngày học của em (`YYYY-MM-DD`), có thao tác học lúc `time`. */
export function learningDay(date: string, time = '20:00'): EnrollmentInputV3['daily'][number] {
  return { activityDate: date, learningActions: 3, lastLearningAt: vn(date, time) };
}
