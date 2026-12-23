import { z } from 'zod';
import { RuleGroup, Severity } from '@/db/enums';
import { vnDateKey } from '../helpers';
import { bandsMaxSeverity, countBandsSchema, dueAndMissed, matchCountBands } from '../measures';
import { type RuleDefinition } from '../types';

const conditionSchema = z.object({ bands: countBandsSchema });
export type Lms06Condition = z.infer<typeof conditionSchema>;

/**
 * LMS-06 — Bỏ bài liên tiếp (docs/rules/08): chuỗi bài bỏ liền nhau tính từ bài đến hạn
 * gần nhất trở về trước; bài đã nộp (kể cả trễ) ngắt chuỗi.
 */
export const lms06: RuleDefinition<Lms06Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'LMS-06',
    ruleName: 'Bỏ bài liên tiếp',
    ruleGroup: RuleGroup.LMS,
    scope: 'PER_COURSE',
    priority: 26,
    signal: 'LMS',
    requires: 'LMS',
  },
  conditionSchema,
  defaultCondition: {
    bands: [
      { min: 2, severity: Severity.MEDIUM },
      { min: 3, severity: Severity.HIGH },
    ],
  },
  maxSeverity: (c) => bandsMaxSeverity(c.bands) ?? Severity.HIGH,

  evaluate({ facts, asOf }, c) {
    const { due } = dueAndMissed(facts);
    const streak: string[] = [];
    for (let i = due.length - 1; i >= 0; i -= 1) {
      const a = due[i];
      if (!a || a.submittedAt !== null) break;
      streak.push(a.activity.activityKey);
    }
    const severity = matchCountBands(c.bands, streak.length);
    if (!severity) return { hit: null };
    return {
      hit: {
        severity,
        reason: `Đã bỏ ${streak.length} bài liên tiếp gần nhất.`,
        inputSnapshot: {
          asOf: vnDateKey(asOf),
          missedStreak: streak.length,
          activities: streak.reverse().join(' ; '),
        },
      },
    };
  },
};
