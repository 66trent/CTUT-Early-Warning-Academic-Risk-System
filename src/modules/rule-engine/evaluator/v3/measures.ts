import { z } from 'zod';
import { AttendanceMark, type Severity } from '@/db/enums';
import { DAY_MS, maxSeverity, severitySchema } from '../helpers';
import {
  type ActivityFact,
  type EnrollmentFactsV3,
  type HeldMark,
  type SessionFact,
} from './types';

/** Phép đo dùng chung của bộ luật 3 (luật + điểm ưu tiên). Hàm thuần. */

const WEEK_MS = 7 * DAY_MS;

/** Dải theo số đếm nguyên: `count ≥ min` → mức; lấy dải cao nhất. */
export const countBandsSchema = z
  .array(z.object({ min: z.number().int().min(1).max(100), severity: severitySchema }))
  .min(1);
export type CountBands = z.infer<typeof countBandsSchema>;

export function matchCountBands(bands: CountBands, count: number): Severity | null {
  return maxSeverity(bands.filter((b) => count >= b.min).map((b) => b.severity));
}

export const bandsMaxSeverity = (bands: readonly { severity: Severity }[]) =>
  maxSeverity(bands.map((b) => b.severity));

const isAbsent = (m: AttendanceMark, countExcused: boolean) =>
  m === AttendanceMark.A || (countExcused && m === AttendanceMark.E);

/** `V` — số buổi trong `H` em vắng (`A`, cộng `E` khi tính vắng có phép). */
export function absences(held: readonly HeldMark[], countExcused: boolean): number {
  return held.filter((h) => isAbsent(h.mark, countExcused)).length;
}

/** Chuỗi buổi vắng liền nhau tính từ buổi gần nhất trở về trước (`P`/`L` ngắt chuỗi). */
export function absenceStreak(
  held: readonly HeldMark[],
  countExcused: boolean,
): { length: number; latest: HeldMark | null } {
  let length = 0;
  for (let i = held.length - 1; i >= 0; i -= 1) {
    const h = held[i];
    if (!h || !isAbsent(h.mark, countExcused)) break;
    length += 1;
  }
  return { length, latest: length > 0 ? (held.at(-1) ?? null) : null };
}

/** Bài đến hạn của em (`D`, trừ bài nghi lỗi) và bài bỏ (`B`, đến hạn mà chưa nộp tại asOf). */
export function dueAndMissed(facts: EnrollmentFactsV3): {
  due: ActivityFact[];
  missed: ActivityFact[];
} {
  const due = facts.lms.activities.filter((a) => a.due && !a.suspect);
  return { due, missed: due.filter((a) => a.submittedAt === null) };
}

/**
 * `K` (ENG-01) — số buổi của em (đã học, không nghi lỗi, lớp có thao tác học) bắt đầu SAU lần có
 * hoạt động học gần nhất; chưa từng có hoạt động học thì đếm mọi buổi từ đầu học kỳ / lúc ghi danh.
 */
export function inactiveSessions(facts: EnrollmentFactsV3): { count: number; since: Date | null } {
  const last = facts.engagement.lastLearningAt;
  const count = facts.engagement.activeSessions.filter(
    (s) => last === null || s.session.startAt > last,
  ).length;
  return { count, since: last };
}

/** Tuần học (1, 2, …) chứa thời điểm `at`, tính đều từ ngày bắt đầu học kỳ. */
export const weekOf = (termStart: Date, at: Date) =>
  Math.floor((at.getTime() - termStart.getTime()) / WEEK_MS) + 1;

/** Tuần k đã kết thúc tại asOf (asOf ≥ 23:59:59 ngày cuối tuần k). */
export const weekEnded = (termStart: Date, week: number, asOf: Date) =>
  termStart.getTime() + week * WEEK_MS - 1000 <= asOf.getTime();

const weekOfDay = (termStart: Date, day: string) =>
  weekOf(termStart, new Date(`${day}T00:00:00+07:00`));

/**
 * Tuần có buổi của em đã kết thúc tại asOf VÀ lớp có thao tác học trong tuần (cả lớp không ai học
 * → không xét tuần đó), mới nhất trước, kèm số ngày em có hoạt động học.
 */
export function sessionWeeks(
  sessions: readonly SessionFact[],
  learningDays: ReadonlySet<string>,
  classLearningDays: ReadonlySet<string>,
  termStart: Date,
  asOf: Date,
): { week: number; days: number }[] {
  const classWeeks = new Set([...classLearningDays].map((d) => weekOfDay(termStart, d)));
  const weeks = new Set(
    sessions
      .map((s) => weekOf(termStart, s.session.startAt))
      .filter((w) => w >= 1 && weekEnded(termStart, w, asOf) && classWeeks.has(w)),
  );
  const daysPerWeek = new Map<number, number>();
  for (const day of learningDays) {
    const w = weekOfDay(termStart, day);
    daysPerWeek.set(w, (daysPerWeek.get(w) ?? 0) + 1);
  }
  return [...weeks]
    .sort((a, b) => b - a)
    .map((week) => ({ week, days: daysPerWeek.get(week) ?? 0 }));
}

/** Phần vạn làm tròn nửa lên: `round(10000 × score / max)` — so sánh điểm bằng số nguyên. */
export const basisPoints = (score: number, max: number) => Math.round((score * 10000) / max + 1e-9);
