import { z } from 'zod';
import { LmsActivityType, RuleGroup, Severity } from '@/db/enums';
import { severitySchema, vnDateKey } from '../helpers';
import { type EnrollmentFacts, type RuleDefinition } from '../types';

const conditionSchema = z.object({
  /** Chỉ xét trắc nghiệm có từ số em này đã nộp. */
  minSubmitters: z.number().int().min(2).max(500),
  /** Lượt quá nhanh khi thời gian làm dưới tỷ lệ này (%) trung vị của lớp. */
  fastPercent: z.number().int().min(1).max(100),
  /** Số bài làm quá nhanh từ mức này thì báo. */
  minQuizzes: z.number().int().min(1).max(50),
  severity: severitySchema,
});
export type Lms08Condition = z.infer<typeof conditionSchema>;

/** Thời gian làm (giây) lượt nộp ĐẦU TIÊN của em cho 1 trắc nghiệm tại asOf. */
function ownDuration(facts: EnrollmentFacts, activityId: string, asOf: Date): number | null {
  const first = facts.input.attempts
    .filter((a) => a.activityId === activityId && a.submittedAt && a.submittedAt <= asOf)
    .sort(
      (a, b) => a.startedAt.getTime() - b.startedAt.getTime() || a.attemptNumber - b.attemptNumber,
    )[0];
  if (!first?.submittedAt) return null;
  const seconds = Math.floor((first.submittedAt.getTime() - first.startedAt.getTime()) / 1000);
  return seconds >= 0 ? seconds : null;
}

/** `100 × t < fast × m`; số lượt chẵn (2 giá trị giữa a, b): `200 × t < fast × (a + b)` — số nguyên. */
export function fasterThanMedian(
  t: number,
  sorted: readonly number[],
  fastPercent: number,
): boolean {
  const n = sorted.length;
  const mid = Math.floor(n / 2);
  if (n % 2 === 1) return 100 * t < fastPercent * (sorted[mid] ?? 0);
  return 200 * t < fastPercent * ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0));
}

/**
 * LMS-08 — Làm trắc nghiệm quá nhanh (thử nghiệm, docs/rules/08): so thời gian làm lượt nộp
 * đầu của em với trung vị của lớp; chỉ xét trắc nghiệm có ≥ `minSubmitters` em đã nộp.
 */
export const lms08: RuleDefinition<Lms08Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'LMS-08',
    ruleName: 'Làm trắc nghiệm quá nhanh',
    ruleGroup: RuleGroup.LMS,
    scope: 'PER_COURSE',
    priority: 28,
    signal: null,
    experimental: true,
    requires: 'LMS',
  },
  conditionSchema,
  defaultCondition: { minSubmitters: 5, fastPercent: 25, minQuizzes: 2, severity: Severity.LOW },
  maxSeverity: (c) => c.severity,

  evaluate({ facts, asOf }, c) {
    const fast: string[] = [];
    for (const a of facts.lms.activities) {
      if (a.activity.activityType !== LmsActivityType.QUIZ) continue;
      const durations = facts.input.section?.quizDurations.get(a.activity.activityId) ?? [];
      if (durations.length < c.minSubmitters) continue;
      const t = ownDuration(facts, a.activity.activityId, asOf);
      if (t !== null && fasterThanMedian(t, durations, c.fastPercent))
        fast.push(a.activity.activityKey);
    }
    if (fast.length < c.minQuizzes) return { hit: null };
    return {
      hit: {
        severity: c.severity,
        reason: `${fast.length} bài trắc nghiệm làm nhanh bất thường so với lớp.`,
        inputSnapshot: {
          asOf: vnDateKey(asOf),
          fastQuizzes: fast.length,
          activities: fast.join(' ; '),
        },
      },
    };
  },
};
