import { z } from 'zod';
import { LmsActivityType, RuleGroup, Severity } from '@/db/enums';
import { severitySchema, vnDateKey } from '../helpers';
import { type RuleDefinition } from '../types';

const conditionSchema = z.object({
  /** Số bài nộp trễ từ mức này… */
  minLate: z.number().int().min(1).max(50),
  /** …và chiếm từ tỷ lệ này (%) số bài đã nộp. */
  percent: z.number().int().min(1).max(100),
  severity: severitySchema,
});
export type Lms04Condition = z.infer<typeof conditionSchema>;

/**
 * LMS-04 — Nộp trễ nhiều (docs/rules/08): chỉ nộp bài (trắc nghiệm đóng đúng giờ). Trong `N`
 * bài em đã nộp tại asOf, `S` bài nộp sau hạn của em.
 */
export const lms04: RuleDefinition<Lms04Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'LMS-04',
    ruleName: 'Nộp trễ nhiều',
    ruleGroup: RuleGroup.LMS,
    scope: 'PER_COURSE',
    priority: 24,
    signal: null,
    requires: 'LMS',
  },
  conditionSchema,
  defaultCondition: { minLate: 2, percent: 30, severity: Severity.LOW },
  maxSeverity: (c) => c.severity,

  evaluate({ facts, asOf }, c) {
    const submitted = facts.lms.activities.filter(
      (a) => a.activity.activityType === LmsActivityType.ASSIGNMENT && a.submittedAt !== null,
    );
    const late = submitted.filter((a) => a.dueAt && a.submittedAt && a.submittedAt > a.dueAt);
    const s = late.length;
    const n = submitted.length;
    if (s < c.minLate || s * 100 < c.percent * n) return { hit: null };
    return {
      hit: {
        severity: c.severity,
        reason: `Nộp trễ ${s}/${n} bài đã nộp.`,
        inputSnapshot: {
          asOf: vnDateKey(asOf),
          lateCount: s,
          submitted: n,
          lateActivities: late.map((a) => a.activity.activityKey).join(' ; '),
        },
      },
    };
  },
};
