import { z } from 'zod';
import { LmsActivityType, RuleGroup, Severity } from '@/db/enums';
import { severitySchema, vnDateKey } from '../helpers';
import { type RuleDefinition } from '../types';

const HOUR_MS = 3600 * 1000;

const conditionSchema = z.object({
  /** Chỉ xét bài mở nộp từ số giờ này trước hạn (loại bài làm ngay trên lớp). */
  minOpenHours: z.number().int().min(1).max(720),
  /** Cần số bài nộp đúng hạn từ mức này. */
  minSubmissions: z.number().int().min(1).max(50),
  /** "Sát giờ chót" = nộp trong số giờ cuối này trước hạn. */
  lastHours: z.number().int().min(1).max(48),
  /** Tỷ lệ bài nộp sát giờ từ mức này (%) thì báo. */
  percent: z.number().int().min(1).max(100),
  severity: severitySchema,
});
export type Lms07Condition = z.infer<typeof conditionSchema>;

/**
 * LMS-07 — Nộp sát giờ chót (thử nghiệm, docs/rules/08): chỉ nộp bài mở nộp ≥ `minOpenHours`
 * trước hạn của em (lúc mở = giờ "cho nộp từ", không có thì lúc thêm bài; không biết cả hai → bỏ).
 * Trong các bài em nộp đúng hạn, tỷ lệ nộp trong `lastHours` giờ cuối (tính cả đúng `lastHours`).
 */
export const lms07: RuleDefinition<Lms07Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'LMS-07',
    ruleName: 'Nộp sát giờ chót',
    ruleGroup: RuleGroup.LMS,
    scope: 'PER_COURSE',
    priority: 27,
    signal: null,
    experimental: true,
    requires: 'LMS',
  },
  conditionSchema,
  defaultCondition: {
    minOpenHours: 24,
    minSubmissions: 4,
    lastHours: 2,
    percent: 60,
    severity: Severity.LOW,
  },
  maxSeverity: (c) => c.severity,

  evaluate({ facts, asOf }, c) {
    const onTime = facts.lms.activities.filter((a) => {
      const open = a.activity.opensAt ?? a.activity.addedAt;
      return (
        a.activity.activityType === LmsActivityType.ASSIGNMENT &&
        a.dueAt !== null &&
        open !== null &&
        a.dueAt.getTime() - open.getTime() >= c.minOpenHours * HOUR_MS &&
        a.submittedAt !== null &&
        a.submittedAt <= a.dueAt
      );
    });
    const m = onTime.length;
    if (m < c.minSubmissions) return { hit: null };
    const close = onTime.filter(
      (a) =>
        a.dueAt &&
        a.submittedAt &&
        a.dueAt.getTime() - a.submittedAt.getTime() <= c.lastHours * HOUR_MS,
    ).length;
    if (close * 100 < c.percent * m) return { hit: null };
    return {
      hit: {
        severity: c.severity,
        reason: `${close}/${m} bài nộp trong ${c.lastHours} giờ cuối trước hạn.`,
        inputSnapshot: { asOf: vnDateKey(asOf), closeToDeadline: close, onTime: m },
      },
    };
  },
};
