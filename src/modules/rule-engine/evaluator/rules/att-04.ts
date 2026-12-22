import { z } from 'zod';
import { RuleGroup, Severity } from '@/db/enums';
import { formatVnDate, vnDateKey } from '../helpers';
import { absenceStreak, bandsMaxSeverity, countBandsSchema, matchCountBands } from '../measures';
import { type RuleDefinition } from '../types';

const conditionSchema = z.object({
  /** Tính cả vắng có phép vào chuỗi (người dùng chốt 2026-12-19: bắt được em nghỉ dài dù có phép). */
  countExcused: z.boolean(),
  bands: countBandsSchema,
});
export type Att04Condition = z.infer<typeof conditionSchema>;

/**
 * ATT-04 — Vắng liên tiếp (docs/rules/08): chuỗi buổi vắng liền nhau tính từ buổi gần nhất
 * trong `H`. Buổi chờ / bỏ sót / nghi lỗi / em không có dấu không nằm trong `H` → không cộng, không
 * ngắt chuỗi; `P` / `L` ngắt chuỗi.
 */
export const att04: RuleDefinition<Att04Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'ATT-04',
    ruleName: 'Vắng liên tiếp',
    ruleGroup: RuleGroup.ATTENDANCE,
    scope: 'PER_COURSE',
    priority: 14,
    signal: 'ATTENDANCE',
    requires: 'ATTENDANCE',
  },
  conditionSchema,
  defaultCondition: {
    countExcused: true,
    bands: [
      { min: 2, severity: Severity.MEDIUM },
      { min: 3, severity: Severity.HIGH },
    ],
  },
  maxSeverity: (c) => bandsMaxSeverity(c.bands) ?? Severity.HIGH,

  evaluate({ facts, asOf }, c) {
    const streak = absenceStreak(facts.attendance.held, c.countExcused);
    const severity = matchCountBands(c.bands, streak.length);
    if (!severity || !streak.latest) return { hit: null };
    return {
      hit: {
        severity,
        reason: `Đang vắng ${streak.length} buổi liên tiếp (gần nhất ngày ${formatVnDate(streak.latest.session.startAt)}).`,
        inputSnapshot: {
          asOf: vnDateKey(asOf),
          absenceStreak: streak.length,
          latestSession: streak.latest.session.sessionKey,
        },
      },
    };
  },
};
