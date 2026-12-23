import { z } from 'zod';
import { RuleGroup, Severity } from '@/db/enums';
import { maxSeverity, severitySchema, vnDateKey } from '../helpers';
import { dueAndMissed } from '../measures';
import { type RuleDefinition } from '../types';

const conditionSchema = z.object({
  /** `B ≥ minMissed` VÀ `B × 100 ≥ percent × D` → mức; lấy dải cao nhất. */
  bands: z
    .array(
      z.object({
        minMissed: z.number().int().min(1).max(100),
        percent: z.number().int().min(1).max(100),
        severity: severitySchema,
      }),
    )
    .min(1),
});
export type Lms05Condition = z.infer<typeof conditionSchema>;

/** LMS-05 — Bỏ bài (docs/rules/08): trắc nghiệm + nộp bài, theo tỷ lệ bài đến hạn của em. */
export const lms05: RuleDefinition<Lms05Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'LMS-05',
    ruleName: 'Bỏ bài',
    ruleGroup: RuleGroup.LMS,
    scope: 'PER_COURSE',
    priority: 25,
    signal: 'LMS',
    requires: 'LMS',
  },
  conditionSchema,
  defaultCondition: {
    bands: [
      { minMissed: 2, percent: 20, severity: Severity.MEDIUM },
      { minMissed: 3, percent: 40, severity: Severity.HIGH },
    ],
  },
  maxSeverity: (c) => maxSeverity(c.bands.map((b) => b.severity)) ?? Severity.HIGH,

  evaluate({ facts, asOf }, c) {
    const { due, missed } = dueAndMissed(facts);
    const b = missed.length;
    const d = due.length;
    const severity = maxSeverity(
      c.bands.filter((x) => b >= x.minMissed && b * 100 >= x.percent * d).map((x) => x.severity),
    );
    const latest = missed.at(-1);
    if (!severity || !latest) return { hit: null };
    return {
      hit: {
        severity,
        reason: `Đã bỏ ${b}/${d} bài đến hạn (gần nhất: ${latest.activity.name}).`,
        inputSnapshot: {
          asOf: vnDateKey(asOf),
          missedActivityCount: b,
          dueCount: d,
          missedActivities: missed.map((m) => m.activity.activityKey).join(' ; '),
        },
      },
    };
  },
};
