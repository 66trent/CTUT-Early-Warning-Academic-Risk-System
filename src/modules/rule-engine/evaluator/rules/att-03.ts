import { z } from 'zod';
import { AttendanceMark, RuleGroup, Severity } from '@/db/enums';
import { severitySchema, vnDateKey } from '../helpers';
import { type RuleDefinition } from '../types';

const conditionSchema = z.object({
  /** Số buổi đi trễ (`L`) trong các buổi đã học từ mức này thì báo. */
  minLate: z.number().int().min(1).max(50),
  severity: severitySchema,
});
export type Att03Condition = z.infer<typeof conditionSchema>;

/** ATT-03 — Đi trễ nhiều (thử nghiệm, docs/rules/08): số buổi `L` trong `H`. */
export const att03: RuleDefinition<Att03Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'ATT-03',
    ruleName: 'Đi trễ nhiều',
    ruleGroup: RuleGroup.ATTENDANCE,
    scope: 'PER_COURSE',
    priority: 13,
    signal: null,
    experimental: true,
    requires: 'ATTENDANCE',
  },
  conditionSchema,
  defaultCondition: { minLate: 3, severity: Severity.LOW },
  maxSeverity: (c) => c.severity,

  evaluate({ facts, asOf }, c) {
    const held = facts.attendance.held;
    const late = held.filter((h) => h.mark === AttendanceMark.L).length;
    if (late < c.minLate) return { hit: null };
    return {
      hit: {
        severity: c.severity,
        reason: `Đã đi trễ ${late}/${held.length} buổi đã học.`,
        inputSnapshot: { asOf: vnDateKey(asOf), lateSessions: late, held: held.length },
      },
    };
  },
};
