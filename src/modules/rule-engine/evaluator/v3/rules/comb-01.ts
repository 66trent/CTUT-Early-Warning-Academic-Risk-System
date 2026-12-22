import { z } from 'zod';
import { RuleGroup, Severity } from '@/db/enums';
import { SEVERITY_LABELS } from '@/lib/labels';
import { severityRank, severitySchema, vnDateKey } from '../../helpers';
import { type PriorHitV3, type RuleV3, type SignalSourceV3 } from '../types';

const conditionSchema = z.object({
  /** Số nguồn (điểm danh, bài, truy cập) cùng có dấu hiệu ≥ `minSeverity`. */
  minGroups: z.number().int().min(2).max(3),
  minSeverity: severitySchema,
  severity: severitySchema,
});
export type Comb01V3Condition = z.infer<typeof conditionSchema>;

const SOURCE_NAMES: Record<SignalSourceV3, string> = {
  ATTENDANCE: 'điểm danh',
  LMS: 'bài',
  ENGAGEMENT: 'truy cập',
};

/** Mức cao nhất của từng nguồn đạt ngưỡng, nặng trước. */
function sources(hits: readonly PriorHitV3[], minSeverity: Severity): [SignalSourceV3, Severity][] {
  const highest = new Map<SignalSourceV3, Severity>();
  for (const { signal, severity } of hits) {
    if (!signal || severityRank(severity) < severityRank(minSeverity)) continue;
    const current = highest.get(signal);
    if (!current || severityRank(severity) > severityRank(current)) highest.set(signal, severity);
  }
  return [...highest].sort(([, a], [, b]) => severityRank(b) - severityRank(a));
}

/**
 * COMB-01 — Nhiều nguồn cùng xấu (docs/rules/08 bản 3): trên cùng Enrollment, cùng lần chạy, có
 * dấu hiệu ≥ `minSeverity` ở ≥ `minGroups` trong 3 nguồn. Mặc định `HIGH` (rà soát 2026-12-19 —
 * `CRITICAL` chỉ cho vượt ngưỡng quy chế). Luật mức thấp không có nguồn nên không tính.
 */
export const comb01V3: RuleV3<Comb01V3Condition> = {
  stage: 'COMBINED',
  meta: {
    ruleCode: 'COMB-01',
    ruleName: 'Nhiều nguồn cùng xấu',
    ruleGroup: RuleGroup.COMBINED,
    scope: 'PER_COURSE',
    priority: 90,
    signal: null,
    requires: null,
  },
  conditionSchema,
  defaultCondition: { minGroups: 2, minSeverity: Severity.MEDIUM, severity: Severity.HIGH },
  maxSeverity: (c) => c.severity,

  evaluate({ priorHits, asOf }, c) {
    const found = sources(priorHits, c.minSeverity);
    if (found.length < c.minGroups) return { hit: null };
    return {
      hit: {
        severity: c.severity,
        reason: `Có dấu hiệu ở ${found.length} nguồn: ${found
          .map(([s, sev]) => `${SOURCE_NAMES[s]} (${SEVERITY_LABELS[sev]})`)
          .join(', ')}.`,
        inputSnapshot: {
          asOf: vnDateKey(asOf),
          sources: found.length,
          signals: found.map(([s, sev]) => `${s}:${sev}`).join(' ; '),
        },
      },
    };
  },
};
