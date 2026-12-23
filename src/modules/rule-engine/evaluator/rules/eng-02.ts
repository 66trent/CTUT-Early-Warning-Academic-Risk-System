import { z } from 'zod';
import { RuleGroup, Severity } from '@/db/enums';
import { formatNumber, severitySchema, vnDateKey } from '../helpers';
import { sessionWeeks } from '../measures';
import { type RuleDefinition } from '../types';

const conditionSchema = z.object({
  /** Số tuần có buổi gần nhất ("gần đây"). */
  recentWeeks: z.number().int().min(1).max(8),
  /** Cần số tuần có buổi làm nền (trước "gần đây") từ mức này. */
  minBaselineWeeks: z.number().int().min(1).max(20),
  /** Báo khi trung bình / tuần gần đây dưới tỷ lệ này (%) của nền. */
  dropPercent: z.number().int().min(1).max(100),
  /** Nền cần trung bình từ số ngày học / tuần này. */
  minBaselineDaysPerWeek: z.number().int().min(0).max(7),
  severity: severitySchema,
});
export type Eng02Condition = z.infer<typeof conditionSchema>;

/**
 * ENG-02 — Hoạt động học giảm mạnh (docs/rules/08): chỉ tính tuần có buổi của em đã kết thúc;
 * so trung bình ngày có hoạt động học / tuần của `recentWeeks` tuần gần nhất với các tuần trước đó.
 * `r / R < drop% × b / n` ⇔ `100 × r × n < drop × b × R` (số nguyên); nền `b ≥ minDays × n`.
 */
export const eng02: RuleDefinition<Eng02Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'ENG-02',
    ruleName: 'Hoạt động học giảm mạnh',
    ruleGroup: RuleGroup.ENGAGEMENT,
    scope: 'PER_COURSE',
    priority: 32,
    signal: 'ENGAGEMENT',
    requires: 'ENGAGEMENT',
  },
  conditionSchema,
  defaultCondition: {
    recentWeeks: 2,
    minBaselineWeeks: 2,
    dropPercent: 50,
    minBaselineDaysPerWeek: 1,
    severity: Severity.MEDIUM,
  },
  maxSeverity: (c) => c.severity,

  evaluate({ facts, asOf }, c) {
    const section = facts.input.section;
    if (!section) return { hit: null };
    const weeks = sessionWeeks(
      facts.engagement.sessions,
      facts.engagement.learningDays,
      section.classLearningDays,
      section.input.termStart,
      asOf,
    );
    const recent = weeks.slice(0, c.recentWeeks);
    const baseline = weeks.slice(c.recentWeeks);
    if (recent.length < c.recentWeeks || baseline.length < c.minBaselineWeeks) return { hit: null };
    const r = recent.reduce((s, w) => s + w.days, 0);
    const b = baseline.reduce((s, w) => s + w.days, 0);
    const n = baseline.length;
    if (b < c.minBaselineDaysPerWeek * n) return { hit: null };
    if (100 * r * n >= c.dropPercent * b * c.recentWeeks) return { hit: null };
    return {
      hit: {
        severity: c.severity,
        reason: `Số ngày học trên Moodle giảm từ ${formatNumber(b / n, 1)} xuống ${formatNumber(r / c.recentWeeks, 1)} ngày/tuần.`,
        inputSnapshot: {
          asOf: vnDateKey(asOf),
          recentDays: r,
          recentWeeks: c.recentWeeks,
          baselineDays: b,
          baselineWeeks: n,
          weeks: weeks.map((w) => `${w.week}:${w.days}`).join(' ; '),
        },
      },
    };
  },
};
