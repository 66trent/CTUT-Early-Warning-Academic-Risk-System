import { z } from 'zod';
import { RuleGroup, Severity } from '@/db/enums';
import { severitySchema, vnDateKey } from '../../helpers';
import { absences } from '../measures';
import { type RuleV3 } from '../types';

const conditionSchema = z.object({
  countExcused: z.boolean(),
  /** Chỉ xét khi số buổi đã học (`H`) từ mức này. */
  minSessions: z.number().int().min(1).max(50),
  /** Và số buổi vắng từ mức này. */
  minAbsences: z.number().int().min(1).max(50),
  /** Ngưỡng cấm thi (%). */
  limitPercent: z.number().int().min(1).max(100),
  severity: severitySchema,
});
export type Att05Condition = z.infer<typeof conditionSchema>;

/**
 * ATT-05 — Nhịp vắng (docs/rules/08 bản 3): giữ nhịp vắng trên các buổi đã học tới cuối kỳ sẽ vượt
 * ngưỡng cấm thi. Không xét khi em đã vượt ngưỡng ở `ATT-01` (`V × 100 > limit × T`).
 */
export const att05: RuleV3<Att05Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'ATT-05',
    ruleName: 'Nhịp vắng (dự báo cấm thi)',
    ruleGroup: RuleGroup.ATTENDANCE,
    scope: 'PER_COURSE',
    priority: 15,
    signal: 'ATTENDANCE',
    requires: 'ATTENDANCE',
  },
  conditionSchema,
  defaultCondition: {
    countExcused: true,
    minSessions: 5,
    minAbsences: 2,
    limitPercent: 20,
    severity: Severity.HIGH,
  },
  maxSeverity: (c) => c.severity,

  evaluate({ facts, asOf }, c) {
    const { total, held } = facts.attendance;
    const h = held.length;
    const absent = absences(held, c.countExcused);
    if (h < c.minSessions || total <= 0 || absent * 100 > c.limitPercent * total)
      return { hit: null };
    if (absent < c.minAbsences || absent * 100 <= c.limitPercent * h) return { hit: null };
    const projected = Math.ceil((absent * total) / h);
    return {
      hit: {
        severity: c.severity,
        reason: `Vắng ${absent}/${h} buổi đã học; giữ nhịp này, cuối kỳ khoảng ${projected}/${total} buổi — vượt ngưỡng cấm thi.`,
        inputSnapshot: { asOf: vnDateKey(asOf), held: h, absentSessions: absent, total, projected },
      },
    };
  },
};
