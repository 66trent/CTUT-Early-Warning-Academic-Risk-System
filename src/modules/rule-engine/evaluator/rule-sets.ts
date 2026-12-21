import { type z } from 'zod';
import { type RuleGroup, type Severity } from '@/db/enums';
import { DEFAULT_RISK_SCORE_CONFIG, riskScoreConfigSchema } from './config';
import { RULES } from './rules';
import { DEFAULT_RISK_SCORE_CONFIG_V3, riskScoreConfigV3Schema } from './v3/config';
import { RULES_V3 } from './v3/rules';

/**
 * Hai bộ luật chạy song song tới Phase 18 (người dùng chốt 2026-12-20, docs/rules/08, 11):
 * - `V2` — 12 luật bản 2 (điểm danh theo tiết, học lực) cho học kỳ thường;
 * - `V3` — 14 luật bản 3 (theo buổi / bài / ngày trên Moodle) cho học kỳ chạy lại (NCKH).
 * Phiên bản luật (`RuleVersion.ruleSet`) thuộc đúng 1 bộ; mỗi (mã luật, bộ) tối đa 1 bản ACTIVE.
 * Phase 18 xóa bộ 2.
 */
export const RULE_SETS = ['V3', 'V2'] as const;
export type RuleSet = (typeof RULE_SETS)[number];

/** Phần chung của định nghĩa luật mà tầng cấu hình cần (bộ nào cũng có). */
export interface RuleSpec {
  meta: {
    ruleCode: string;
    ruleName: string;
    ruleGroup: RuleGroup;
    scope: string;
    priority: number;
  };
  conditionSchema: z.ZodType<unknown>;
  defaultCondition: unknown;
  maxSeverity(condition: unknown): Severity;
}

/** Học kỳ chạy lại → bộ 3; học kỳ thường → bộ 2 (tới Phase 18). */
export const ruleSetForTerm = (term: { isReplay: boolean }): RuleSet =>
  term.isReplay ? 'V3' : 'V2';

export function listRuleSpecs(set: RuleSet): readonly RuleSpec[] {
  return set === 'V3' ? RULES_V3 : RULES;
}

export function getRuleSpec(ruleCode: string, set: RuleSet): RuleSpec | undefined {
  return listRuleSpecs(set).find((r) => r.meta.ruleCode === ruleCode);
}

/** Bộ có định nghĩa luật này (luật dùng chung mã có ở cả 2 bộ). */
export const ruleSetsOf = (ruleCode: string): RuleSet[] =>
  RULE_SETS.filter((set) => getRuleSpec(ruleCode, set) !== undefined);

export function riskScoreSchemaOf(set: RuleSet): z.ZodType<unknown> {
  return set === 'V3' ? riskScoreConfigV3Schema : riskScoreConfigSchema;
}

export function defaultRiskScoreOf(set: RuleSet): unknown {
  return set === 'V3' ? DEFAULT_RISK_SCORE_CONFIG_V3 : DEFAULT_RISK_SCORE_CONFIG;
}

export const isRuleSet = (value: unknown): value is RuleSet => value === 'V2' || value === 'V3';
