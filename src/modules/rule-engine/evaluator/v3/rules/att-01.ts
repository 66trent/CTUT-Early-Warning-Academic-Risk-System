import { z } from 'zod';
import { RuleGroup, Severity } from '@/db/enums';
import {
  formatPercent,
  matchPercentBands,
  maxSeverity,
  percentBandsSchema,
  vnDateKey,
} from '../../helpers';
import { absences } from '../measures';
import { type RuleV3 } from '../types';

const conditionSchema = z.object({
  /** Tính cả vắng có phép (quy chế: có phép và không phép đều tính). */
  countExcused: z.boolean(),
  bands: percentBandsSchema,
});
export type Att01V3Condition = z.infer<typeof conditionSchema>;

/** Ngưỡng cấm thi = dải "vượt quá" có mức cao nhất (mặc định > 20%). */
function limitPercent(c: Att01V3Condition): number | null {
  const exceed = c.bands.filter((b) => b.op === 'gt');
  const top = maxSeverity(exceed.map((b) => b.severity));
  return exceed.find((b) => b.severity === top)?.percent ?? null;
}

/** Câu hành động: còn được vắng mấy buổi trước khi vượt ngưỡng cấm thi. */
function actionSentence(absent: number, total: number, limit: number | null): string {
  if (limit === null) return '';
  if (absent * 100 > limit * total) return ' · đã vượt ngưỡng cấm thi theo quy chế (tham khảo).';
  const left = Math.floor((limit * total) / 100) - absent;
  return left > 0 ? ` · còn được vắng ${left} buổi.` : ' · không còn được vắng thêm buổi nào.';
}

/**
 * ATT-01 — Vắng gần ngưỡng cấm thi (docs/rules/08 bản 3): `V / T`, đếm theo BUỔI, mẫu số cả học
 * kỳ. Căn cứ Quy chế 336 Điều 7 khoản 2 điểm d. Hệ thống CHỈ cảnh báo, KHÔNG ghi điểm F / cấm thi.
 */
export const att01V3: RuleV3<Att01V3Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'ATT-01',
    ruleName: 'Vắng gần ngưỡng cấm thi',
    ruleGroup: RuleGroup.ATTENDANCE,
    scope: 'PER_COURSE',
    priority: 10,
    signal: 'ATTENDANCE',
    requires: 'ATTENDANCE',
  },
  conditionSchema,
  defaultCondition: {
    countExcused: true,
    bands: [
      { percent: 10, op: 'gte', severity: Severity.MEDIUM },
      { percent: 15, op: 'gte', severity: Severity.HIGH },
      { percent: 20, op: 'gt', severity: Severity.CRITICAL },
    ],
  },
  maxSeverity: (c) => maxSeverity(c.bands.map((b) => b.severity)) ?? Severity.CRITICAL,

  evaluate({ facts, asOf }, c) {
    const { total, held, suspect, untaken } = facts.attendance;
    if (total <= 0) return { hit: null };
    const absent = absences(held, c.countExcused);
    const { severity } = matchPercentBands(c.bands, absent, total);
    if (!severity) return { hit: null };
    const limit = limitPercent(c);
    return {
      hit: {
        severity,
        reason:
          `Vắng ${absent}/${total} buổi (${formatPercent(absent / total)})` +
          (actionSentence(absent, total, limit) || '.'),
        inputSnapshot: {
          asOf: vnDateKey(asOf),
          total,
          held: held.length,
          absentSessions: absent,
          suspectSessions: suspect,
          untakenSessions: untaken,
          limitPercent: limit,
          rate: absent / total,
        },
      },
    };
  },
};
