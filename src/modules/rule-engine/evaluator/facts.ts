import { DataStatus, LmsActivityType } from '@/db/enums';
import { DAY_MS, vnDateKey } from './helpers';
import { type RiskScoreConfig } from './config';
import { appliesTo, classActiveSessions, endOfVnDay, isSessionOf } from './section';
import {
  type ActivityFact,
  type ActivityInput,
  type EnrollmentFacts,
  type EnrollmentInput,
  type HeldMark,
  type SectionFacts,
} from './types';

/** 23:59:59.999 của 1 ngày `YYYY-MM-DD` giờ Việt Nam. */
export { endOfVnDay };

const visibleOverride = (setAt: Date | null, asOf: Date) => setAt === null || setAt <= asOf;

/** Mốc muộn nhất của danh sách hạn (em có nhiều hạn riêng: lấy hạn có lợi cho em). */
function latest(dates: readonly Date[]): Date | null {
  return dates.reduce<Date | null>((max, d) => (max === null || d > max ? d : max), null);
}

/**
 * Hạn của em tại asOf (docs/rules/08 "Nhóm bài"): gia hạn cá nhân đã cấp → hạn riêng nhóm đã đặt
 * → hạn chung → (trắc nghiệm không hạn) hạn suy ra từ cả lớp. NULL = bài không có hạn.
 */
function dueOf(
  activity: ActivityInput,
  input: EnrollmentInput,
  section: SectionFacts,
  asOf: Date,
): Date | null {
  const personal = latest(
    input.personalOverrides
      .filter((o) => o.activityId === activity.activityId && visibleOverride(o.setAt, asOf))
      .map((o) => o.dueAt),
  );
  if (personal) return personal;
  const group = latest(
    activity.groupOverrides
      .filter((o) => input.groupIds.includes(o.groupId) && visibleOverride(o.setAt, asOf))
      .map((o) => o.dueAt),
  );
  if (group) return group;
  if (activity.dueAt) return activity.dueAt;
  return section.inferredQuizDue.get(activity.activityId) ?? null;
}

/** Lúc nộp đầu tiên tại asOf: trắc nghiệm = lượt nộp sớm nhất; nộp bài = lần nộp đầu (không có thì lần sửa cuối). */
function submittedAt(activity: ActivityInput, input: EnrollmentInput, asOf: Date): Date | null {
  if (activity.activityType === LmsActivityType.QUIZ) {
    return earliest(
      input.attempts
        .filter(
          (a) => a.activityId === activity.activityId && a.submittedAt && a.submittedAt <= asOf,
        )
        .map((a) => a.submittedAt as Date),
    );
  }
  const s = input.submissions.find((x) => x.activityId === activity.activityId);
  const at = s ? (s.firstSubmittedAt ?? s.submittedAt) : null;
  return at && at <= asOf ? at : null;
}

function earliest(dates: readonly Date[]): Date | null {
  return dates.reduce<Date | null>((min, d) => (min === null || d < min ? d : min), null);
}

/** Thứ tự bài: theo hạn của em (bài không hạn xếp cuối), cùng hạn → theo mã bài. */
export function byDueThenKey(a: ActivityFact, b: ActivityFact): number {
  const ta = a.dueAt?.getTime() ?? Number.POSITIVE_INFINITY;
  const tb = b.dueAt?.getTime() ?? Number.POSITIVE_INFINITY;
  if (ta !== tb) return ta < tb ? -1 : 1;
  return a.activity.activityKey.localeCompare(b.activity.activityKey);
}

function attendanceFacts(
  input: EnrollmentInput,
  section: SectionFacts | null,
  config: RiskScoreConfig['attendance'],
): EnrollmentFacts['attendance'] {
  const empty = { total: 0, held: [], untaken: 0, suspect: 0, remaining: 0 };
  if (!section || section.sessions.length === 0) return { status: DataStatus.MISSING, ...empty };
  if (section.invalidEnrollments.has(input.enrollmentId)) {
    return { status: DataStatus.INVALID, ...empty };
  }
  const mine = section.sessions.filter((s) =>
    isSessionOf(s.session, input.groupIds, input.enrolledAt),
  );
  const held = mine.filter((s) => s.state !== 'UPCOMING');
  const count = (state: string) => held.filter((s) => s.state === state).length;
  const own = section.marks.get(input.enrollmentId);
  const heldMarks: HeldMark[] = held.flatMap((s) => {
    const mark = s.state === 'TAKEN' ? own?.get(s.session.sessionId) : undefined;
    return mark ? [{ session: s.session, mark }] : [];
  });
  const facts = {
    // Gồm cả buổi bỏ sót, buổi nghi lỗi: thiếu dữ liệu điểm danh không làm học phần ngắn đi, không
    // được đẩy em qua ngưỡng quy chế (docs/rules/08, sửa 2026-12-22).
    total: mine.length,
    held: heldMarks,
    untaken: count('UNTAKEN'),
    suspect: count('SUSPECT'),
    remaining: mine.length - held.length + count('PENDING'),
  };
  // Quá hạn: bỏ sót + nghi lỗi (đều đã quá hạn chờ) vượt tỷ lệ của các buổi đã học quá hạn chờ.
  const pastGrace = held.filter((s) => s.pastGrace);
  const broken = pastGrace.filter((s) => s.state === 'UNTAKEN' || s.state === 'SUSPECT').length;
  if (pastGrace.length > 0 && broken * 100 > config.maxUntakenPercent * pastGrace.length) {
    return { status: DataStatus.STALE, ...facts };
  }
  return { status: heldMarks.length === 0 ? DataStatus.MISSING : DataStatus.AVAILABLE, ...facts };
}

function lmsFacts(
  input: EnrollmentInput,
  section: SectionFacts | null,
  asOf: Date,
  config: RiskScoreConfig['lms'],
): EnrollmentFacts['lms'] {
  if (!section) return { status: DataStatus.MISSING, activities: [] };
  const activities = section.input.activities
    .filter((a) => appliesTo(a, input.enrollmentId, input.groupIds))
    .map((activity): ActivityFact => {
      const dueAt = dueOf(activity, input, section, asOf);
      const due = dueAt !== null && dueAt <= asOf;
      return {
        activity,
        dueAt,
        due,
        suspect: due && section.suspectActivities.has(activity.activityId),
        submittedAt: submittedAt(activity, input, asOf),
      };
    })
    // Em vào khóa muộn: bài có hạn trước lúc ghi danh không tồn tại với em (câu #8).
    .filter((f) => !(input.enrolledAt && f.dueAt && f.dueAt < input.enrolledAt))
    .sort(byDueThenKey);
  const planned = section.input.coverage?.plannedActivityCount ?? section.input.activities.length;
  if (planned < config.minDueActivities) return { status: DataStatus.NOT_APPLICABLE, activities };
  // Bài nghi lỗi không vào D (như buổi nghi lỗi không vào H).
  const due = activities.filter((a) => a.due && !a.suspect).length;
  return {
    status: due < config.minDueActivities ? DataStatus.MISSING : DataStatus.AVAILABLE,
    activities,
  };
}

function engagementFacts(
  input: EnrollmentInput,
  section: SectionFacts | null,
  asOf: Date,
  config: RiskScoreConfig['engagement'],
): EnrollmentFacts['engagement'] {
  const today = vnDateKey(asOf);
  const learning = input.daily.filter((d) => d.learningActions > 0 && d.activityDate <= today);
  let lastLearningAt: Date | null = null;
  for (const d of learning) {
    // Thiếu giờ thao tác → coi như cuối ngày (ít báo nhầm hơn — docs/rules/08).
    const raw = d.lastLearningAt ?? endOfVnDay(d.activityDate);
    const at = raw > asOf ? asOf : raw;
    if (!lastLearningAt || at > lastLearningAt) lastLearningAt = at;
  }
  const resources = (section?.input.resources ?? []).filter(
    (r) =>
      r.postedAt <= asOf &&
      (input.enrolledAt === null || r.postedAt >= input.enrolledAt) &&
      appliesTo(r, input.enrollmentId, input.groupIds),
  );
  // Buổi nghi lỗi bị loại khỏi mọi phép đếm, kể cả nhóm truy cập (người dùng chốt 2026-12-20).
  const sessions = (section?.sessions ?? []).filter(
    (s) =>
      s.state !== 'UPCOMING' &&
      s.state !== 'SUSPECT' &&
      isSessionOf(s.session, input.groupIds, input.enrolledAt),
  );
  const base = {
    hasSchedule: (section?.sessions.length ?? 0) > 0,
    sessions,
    activeSessions: classActiveSessions(sessions, section?.classLearningDays ?? new Set()),
    lastLearningAt,
    learningDays: new Set(learning.map((d) => d.activityDate)),
    resources,
    viewedAt: new Map(
      input.views
        .filter((v) => v.firstViewedAt <= asOf)
        .map((v) => [v.resourceId, v.firstViewedAt]),
    ),
  };
  const logUntil = section?.input.coverage?.logUntil ?? null;
  if (!section || !logUntil) return { status: DataStatus.MISSING, ...base };
  if (logUntil.getTime() < asOf.getTime() - config.logLagDays * DAY_MS) {
    return { status: DataStatus.STALE, ...base };
  }
  // Không áp dụng = khóa không dùng nội dung trên Moodle cho em (xét cả nội dung đăng trước lúc em
  // vào khóa — em vào muộn vẫn mở được tài liệu cũ; ENG-03 mới bỏ tài liệu đó khỏi phép đếm).
  const termStart = section.input.termStart;
  const applies = (c: {
    restricted: boolean;
    groupIds: readonly string[];
    enrollmentIds: readonly string[];
  }) => appliesTo(c, input.enrollmentId, input.groupIds);
  const hasContent =
    section.input.resources.some((r) => r.postedAt <= asOf && applies(r)) ||
    section.input.activities.some((a) => (a.addedAt ?? termStart) <= asOf && applies(a));
  if (!hasContent) return { status: DataStatus.NOT_APPLICABLE, ...base };
  return { status: DataStatus.AVAILABLE, ...base };
}

/**
 * Bước 1–4 cho 1 Enrollment (docs/rules/08): chỉ dùng dữ liệu phát sinh tới `asOf` (lọc lại
 * ở đây dù nguồn đã lọc — chống rò rỉ thời gian), suy ra DataStatus 3 nhóm và các con số luật cần.
 */
export function buildEnrollmentFacts(
  input: EnrollmentInput,
  asOf: Date,
  config: RiskScoreConfig,
): EnrollmentFacts {
  return {
    input,
    attendance: attendanceFacts(input, input.section, config.attendance),
    lms: lmsFacts(input, input.section, asOf, config.lms),
    engagement: engagementFacts(input, input.section, asOf, config.engagement),
  };
}
