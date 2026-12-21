import { z } from 'zod';
import { RuleGroup, Severity } from '@/db/enums';
import { severitySchema, vnDateKey } from '../../helpers';
import { type EnrollmentFactsV3, type RuleV3 } from '../types';

const conditionSchema = z.object({
  /** Cần số tài liệu được tính từ mức này. */
  minResources: z.number().int().min(1).max(100),
  /** Báo khi tỷ lệ tài liệu đã mở dưới mức này (%). */
  openPercent: z.number().int().min(1).max(100),
  severity: severitySchema,
});
export type Eng03Condition = z.infer<typeof conditionSchema>;

/**
 * Tài liệu được tính tại asOf: đã có ≥ 1 buổi của em (không nghi lỗi) KẾT THÚC sau lúc đăng và
 * `≤ asOf` — tức đăng trước hoặc trong buổi đó (docs/rules/08 bản 3).
 */
export function countedResources(facts: EnrollmentFactsV3, asOf: Date) {
  return facts.engagement.resources.filter((r) =>
    facts.engagement.sessions.some((s) => r.postedAt < s.endAt && s.endAt <= asOf),
  );
}

/** ENG-03 — Không xem tài liệu (thử nghiệm, docs/rules/08 bản 3). */
export const eng03: RuleV3<Eng03Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'ENG-03',
    ruleName: 'Không xem tài liệu',
    ruleGroup: RuleGroup.ENGAGEMENT,
    scope: 'PER_COURSE',
    priority: 33,
    signal: null,
    experimental: true,
    requires: 'ENGAGEMENT',
  },
  conditionSchema,
  defaultCondition: { minResources: 3, openPercent: 30, severity: Severity.LOW },
  maxSeverity: (c) => c.severity,

  evaluate({ facts, asOf }, c) {
    const counted = countedResources(facts, asOf);
    if (counted.length < c.minResources) return { hit: null };
    const opened = counted.filter((r) => facts.engagement.viewedAt.has(r.resourceId)).length;
    if (opened * 100 >= c.openPercent * counted.length) return { hit: null };
    return {
      hit: {
        severity: c.severity,
        reason: `Mới mở ${opened}/${counted.length} tài liệu đã học tới.`,
        inputSnapshot: { asOf: vnDateKey(asOf), opened, resources: counted.length },
      },
    };
  },
};
