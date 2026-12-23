import { z } from 'zod';
import { RuleGroup, Severity } from '@/db/enums';
import { severitySchema, vnDateKey } from '../helpers';
import { absences } from '../measures';
import { type RuleDefinition } from '../types';
import { examBanSettings } from './att-01';

const conditionSchema = z.object({
  /** Chỉ xét khi số buổi đã học (`H`) từ mức này. */
  minSessions: z.number().int().min(1).max(50),
  /** Và số buổi vắng từ mức này. */
  minAbsences: z.number().int().min(1).max(50),
  severity: severitySchema,
});
export type Att05Condition = z.infer<typeof conditionSchema>;

/**
 * ATT-05 — Nhịp vắng (docs/rules/08): giữ nhịp vắng `V / H` trên số buổi CÒN LẠI thì cuối kỳ vượt
 * ngưỡng cấm thi (hết buổi thì không dự báo). Ngưỡng cấm thi và cách đếm vắng có phép lấy theo
 * ATT-01 đang áp dụng (1 nguồn — tránh 2 luật hiểu "cấm thi" khác nhau). Không xét khi em đã vượt
 * ngưỡng ở ATT-01.
 */
export const att05: RuleDefinition<Att05Condition> = {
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
  defaultCondition: { minSessions: 5, minAbsences: 2, severity: Severity.HIGH },
  maxSeverity: (c) => c.severity,

  evaluate({ facts, asOf, conditions }, c) {
    const { limitPercent: limit, countExcused } = examBanSettings(conditions);
    const { total, held, remaining } = facts.attendance;
    const h = held.length;
    const absent = absences(held, countExcused);
    if (limit === null || h < c.minSessions || total <= 0 || absent * 100 > limit * total) {
      return { hit: null };
    }
    // Vắng cuối kỳ = V + V × R / H; so số nguyên, mẫu số chung H.
    const paced = absent * (h + remaining);
    if (absent < c.minAbsences || paced * 100 <= limit * total * h) return { hit: null };
    const projected = Math.ceil(paced / h);
    return {
      hit: {
        severity: c.severity,
        reason: `Vắng ${absent}/${h} buổi đã học; giữ nhịp này, cuối kỳ khoảng ${projected}/${total} buổi — vượt ngưỡng cấm thi.`,
        inputSnapshot: {
          asOf: vnDateKey(asOf),
          held: h,
          absentSessions: absent,
          total,
          projected,
          limitPercent: limit,
        },
      },
    };
  },
};
