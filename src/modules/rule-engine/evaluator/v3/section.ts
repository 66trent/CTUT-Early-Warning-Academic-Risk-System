import { AttendanceMark, LmsActivityType } from '@/db/enums';
import { DAY_MS, vnDateKey } from '../helpers';
import { type RiskScoreConfigV3 } from './config';
import {
  type ActivityInput,
  type AudienceInput,
  type SectionFacts,
  type SectionInput,
  type SectionMemberInput,
  type SessionFact,
  type SessionInput,
  type SessionState,
} from './types';

const HOUR_MS = 3600 * 1000;

/** Cuối ngày (giờ Việt Nam) của khóa `YYYY-MM-DD`. */
export const endOfVnDay = (dateKey: string) => new Date(`${dateKey}T23:59:59.999+07:00`);

/** Ngày có thao tác học của lớp đã xảy ra tại asOf (thiếu giờ → coi như cuối ngày). */
function visibleClassLearningDays(input: SectionInput, asOf: Date): Set<string> {
  return new Set(
    input.classLearning
      .filter((d) => (d.firstLearningAt ?? endOfVnDay(d.activityDate)) <= asOf)
      .map((d) => d.activityDate),
  );
}

/** Bài / tài liệu áp dụng cho em: không giới hạn, hoặc em / nhóm của em nằm trong danh sách. */
export function appliesTo(
  audience: AudienceInput,
  enrollmentId: string,
  groupIds: readonly string[],
): boolean {
  return (
    !audience.restricted ||
    audience.enrollmentIds.includes(enrollmentId) ||
    groupIds.some((g) => audience.groupIds.includes(g))
  );
}

/** Buổi của em: của cả lớp hoặc nhóm em thuộc, không trước lúc ghi danh (docs/rules/08 "Của em"). */
export function isSessionOf(
  session: SessionInput,
  groupIds: readonly string[],
  enrolledAt: Date | null,
): boolean {
  if (session.groupId !== null && !groupIds.includes(session.groupId)) return false;
  return enrolledAt === null || session.startAt >= enrolledAt;
}

/** Dấu nhìn thấy tại asOf: có lúc ghi thì lúc ghi ≤ asOf, không thì coi như ghi lúc buổi học. */
const markVisible = (recordedAt: Date | null, startAt: Date, asOf: Date) =>
  (recordedAt ?? startAt) <= asOf;

/**
 * Trạng thái từng buổi tại asOf (docs/rules/08 "DataStatus từng nhóm"): chưa học / chờ / bỏ sót /
 * nghi lỗi (đã điểm danh mà không em nào `P`/`L`) / dùng được. Buổi chưa được tạo tại asOf
 * (`sourceCreatedAt > asOf`) không tồn tại.
 */
function classifySessions(
  input: SectionInput,
  asOf: Date,
  config: RiskScoreConfigV3['attendance'],
): {
  sessions: SessionFact[];
  visible: Map<string, { enrollmentId: string; mark: AttendanceMark }[]>;
} {
  const visible = new Map<string, { enrollmentId: string; mark: AttendanceMark }[]>();
  const byId = new Map(input.sessions.map((s) => [s.sessionId, s]));
  for (const m of input.marks) {
    const session = byId.get(m.sessionId);
    if (!session || session.startAt > asOf || !markVisible(m.recordedAt, session.startAt, asOf)) {
      continue;
    }
    visible.set(m.sessionId, [
      ...(visible.get(m.sessionId) ?? []),
      { enrollmentId: m.enrollmentId, mark: m.mark },
    ]);
  }
  const sessions = input.sessions
    .map((session): SessionFact => {
      const created = session.sourceCreatedAt === null || session.sourceCreatedAt <= asOf;
      const pastGrace =
        session.startAt.getTime() + config.takeGraceHours * HOUR_MS <= asOf.getTime();
      const marks = visible.get(session.sessionId) ?? [];
      let state: SessionState;
      if (session.startAt > asOf) state = 'UPCOMING';
      else if (marks.length === 0) state = pastGrace ? 'UNTAKEN' : 'PENDING';
      else if (marks.some((m) => m.mark === AttendanceMark.P || m.mark === AttendanceMark.L)) {
        state = 'TAKEN';
      } else state = 'SUSPECT';
      return {
        session,
        state,
        endAt: new Date(session.startAt.getTime() + session.durationMinutes * 60_000),
        created,
        pastGrace,
      };
    })
    .filter((s) => s.created)
    .sort((a, b) => a.session.startAt.getTime() - b.session.startAt.getTime());
  return { sessions, visible };
}

/** Dấu của từng em ở buổi dùng được; em có 2 dấu cho 1 buổi hoặc dấu trỏ buổi lạ → INVALID. */
function collectMarks(
  input: SectionInput,
  sessions: readonly SessionFact[],
  visible: ReadonlyMap<string, { enrollmentId: string; mark: AttendanceMark }[]>,
) {
  const known = new Set(input.sessions.map((s) => s.sessionId));
  const invalid = new Set(
    input.marks.filter((m) => !known.has(m.sessionId)).map((m) => m.enrollmentId),
  );
  const marks = new Map<string, Map<string, AttendanceMark>>();
  for (const fact of sessions) {
    if (fact.state !== 'TAKEN') continue;
    for (const { enrollmentId, mark } of visible.get(fact.session.sessionId) ?? []) {
      const own = marks.get(enrollmentId) ?? new Map<string, AttendanceMark>();
      if (own.has(fact.session.sessionId)) invalid.add(enrollmentId);
      own.set(fact.session.sessionId, mark);
      marks.set(enrollmentId, own);
    }
  }
  return { marks, invalid };
}

/** Thành viên lớp tính cho bài: chưa rút, đã ghi danh tại asOf, thuộc đối tượng của bài. */
function classOf(activity: ActivityInput, members: readonly SectionMemberInput[], asOf: Date) {
  return members.filter(
    (m) =>
      !m.withdrawn &&
      (m.enrolledAt === null || m.enrolledAt <= asOf) &&
      appliesTo(activity, m.enrollmentId, m.groupIds),
  );
}

/** Lần nộp đầu (≤ asOf) của 1 em cho 1 bài trắc nghiệm. */
function firstSubmission(member: SectionMemberInput, activityId: string, asOf: Date): Date | null {
  let first: Date | null = null;
  for (const a of member.attempts) {
    if (a.activityId !== activityId || !a.submittedAt || a.submittedAt > asOf) continue;
    if (!first || a.submittedAt < first) first = a.submittedAt;
  }
  return first;
}

/**
 * Trắc nghiệm không có hạn (docs/rules/08): đến hạn khi tỷ lệ em của lớp đã nộp ≥
 * `participationThreshold` VÀ đã qua `graceDays` từ lượt làm đầu tiên của lớp — mốc thỏa cả hai là
 * hạn của bài. So tỷ lệ bằng số nguyên phần nghìn.
 */
function inferQuizDue(
  activity: ActivityInput,
  members: readonly SectionMemberInput[],
  asOf: Date,
  config: RiskScoreConfigV3['lms'],
): Date | null {
  const group = classOf(activity, members, asOf);
  if (group.length === 0) return null;
  let firstStart: Date | null = null;
  const submitted: Date[] = [];
  for (const m of group) {
    for (const a of m.attempts) {
      if (a.activityId !== activity.activityId || a.startedAt > asOf) continue;
      if (!firstStart || a.startedAt < firstStart) firstStart = a.startedAt;
    }
    const first = firstSubmission(m, activity.activityId, asOf);
    if (first) submitted.push(first);
  }
  if (!firstStart) return null;
  submitted.sort((a, b) => a.getTime() - b.getTime());
  const threshold = Math.round(config.participationThreshold * 1000);
  const index = submitted.findIndex((_, i) => (i + 1) * 1000 >= threshold * group.length);
  const reached = index >= 0 ? submitted[index] : undefined;
  if (!reached) return null;
  const due = new Date(
    Math.max(reached.getTime(), firstStart.getTime() + config.graceDays * DAY_MS),
  );
  return due <= asOf ? due : null;
}

/** Hạn sớm nhất của bài nhìn thấy tại asOf: hạn chung hoặc hạn riêng nhóm đã đặt. NULL = không hạn. */
function earliestDue(activity: ActivityInput, asOf: Date): Date | null {
  const dues = [
    activity.dueAt,
    ...activity.groupOverrides
      .filter((o) => o.setAt === null || o.setAt <= asOf)
      .map((o) => o.dueAt),
  ].filter((d): d is Date => d !== null);
  return dues.reduce<Date | null>((min, d) => (min === null || d < min ? d : min), null);
}

/** Em đã nộp bài tại asOf: trắc nghiệm = có lượt nộp; nộp bài = có lần nộp. */
function hasSubmitted(member: SectionMemberInput, activity: ActivityInput, asOf: Date): boolean {
  if (activity.activityType === LmsActivityType.QUIZ) {
    return firstSubmission(member, activity.activityId, asOf) !== null;
  }
  return member.submissions.some(
    (s) => s.activityId === activity.activityId && s.submittedAt <= asOf,
  );
}

/**
 * Bài nghi lỗi tại asOf (docs/rules/08 bản 3, người dùng duyệt 2026-12-21): đã đến hạn (hạn chung
 * hoặc hạn riêng nhóm sớm nhất) mà KHÔNG em nào thuộc đối tượng của bài nộp — bài chỉ để nhập điểm
 * bài làm giấy, hoặc bài không dùng. Cùng nguyên tắc buổi nghi lỗi: hiện tượng của cả lớp, không
 * phải của em. Trắc nghiệm không hạn không bao giờ nghi lỗi (chưa ai nộp thì chưa đến hạn).
 */
function suspectActivities(input: SectionInput, asOf: Date): Set<string> {
  const out = new Set<string>();
  for (const activity of input.activities) {
    const due = earliestDue(activity, asOf);
    if (!due || due > asOf) continue;
    const audience = classOf(activity, input.members, asOf);
    if (audience.length > 0 && !audience.some((m) => hasSubmitted(m, activity, asOf))) {
      out.add(activity.activityId);
    }
  }
  return out;
}

/** Thời gian làm (giây) lượt nộp ĐẦU TIÊN của từng em (chưa rút) đã nộp tại asOf (LMS-08). */
function quizDurations(
  activity: ActivityInput,
  members: readonly SectionMemberInput[],
  asOf: Date,
): number[] {
  const durations: number[] = [];
  for (const m of members) {
    if (m.withdrawn) continue;
    const first = m.attempts
      .filter((a) => a.activityId === activity.activityId && a.submittedAt && a.submittedAt <= asOf)
      .sort(
        (a, b) =>
          a.startedAt.getTime() - b.startedAt.getTime() || a.attemptNumber - b.attemptNumber,
      )[0];
    if (!first?.submittedAt) continue;
    const seconds = Math.floor((first.submittedAt.getTime() - first.startedAt.getTime()) / 1000);
    if (seconds >= 0) durations.push(seconds);
  }
  return durations.sort((a, b) => a - b);
}

/** Dữ kiện 1 lớp học phần tại asOf — tính 1 lần cho cả lớp. Hàm thuần. */
export function buildSectionFacts(
  input: SectionInput,
  asOf: Date,
  config: RiskScoreConfigV3,
): SectionFacts {
  const { sessions, visible } = classifySessions(input, asOf, config.attendance);
  const { marks, invalid } = collectMarks(input, sessions, visible);
  const inferredQuizDue = new Map<string, Date>();
  const durations = new Map<string, number[]>();
  for (const activity of input.activities) {
    if (activity.activityType !== LmsActivityType.QUIZ) continue;
    if (!activity.dueAt) {
      const due = inferQuizDue(activity, input.members, asOf, config.lms);
      if (due) inferredQuizDue.set(activity.activityId, due);
    }
    durations.set(activity.activityId, quizDurations(activity, input.members, asOf));
  }
  return {
    input,
    asOf,
    sessions,
    marks,
    invalidEnrollments: invalid,
    inferredQuizDue,
    quizDurations: durations,
    classLearningDays: visibleClassLearningDays(input, asOf),
    suspectActivities: suspectActivities(input, asOf),
  };
}

/**
 * Buổi mà lớp có thao tác học trong khoảng từ ngày buổi đó tới trước ngày buổi kế tiếp của em
 * (buổi cuối: tới asOf). Cả lớp không ai học → không tính buổi đó cho ENG-01 / điểm ưu tiên — cùng
 * nguyên tắc buổi nghi lỗi: hiện tượng của cả lớp (hết nội dung mới, tuần thi) không phải của em.
 */
export function classActiveSessions(
  sessions: readonly SessionFact[],
  classDays: ReadonlySet<string>,
): SessionFact[] {
  const keys = sessions.map((s) => vnDateKey(s.session.startAt));
  const days = [...classDays];
  return sessions.filter((_, i) => {
    const from = keys[i] ?? '';
    const to = keys.slice(i + 1).find((k) => k > from) ?? null;
    return days.some((d) => d >= from && (to === null || d < to));
  });
}
