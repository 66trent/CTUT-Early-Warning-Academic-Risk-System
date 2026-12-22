import { z } from 'zod';
import { getDataSource } from '@/db/data-source';
import { RuleVersion } from '@/db/entities/rule-version.entity';
import { Rule } from '@/db/entities/rule.entity';
import { Term } from '@/db/entities/term.entity';
import { type RuleGroup, RuleStatus, type Severity } from '@/db/enums';
import { getEnv } from '@/lib/env';
import { type ConditionSchema, type ConditionValue } from '../condition-schema';
import { RISK_SCORE_RULE_CODE } from '../evaluator/config';
import {
  getRuleSpec,
  listRuleSpecs,
  RULE_SETS,
  type RuleSet,
  riskScoreSchemaOf,
  ruleSetsOf,
} from '../evaluator/rule-sets';

export interface RuleListItemDto {
  ruleCode: string;
  ruleSet: RuleSet;
  ruleName: string;
  ruleGroup: RuleGroup;
  scope: string;
  activeVersion: number | null;
  activeSeverity: Severity | null;
  activeSince: string | null;
  hasDraft: boolean;
}

export interface RuleVersionDto {
  id: string;
  version: number;
  status: RuleStatus;
  severity: Severity;
  condition: ConditionValue;
  configuredBy: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  lastDryRunAt: string | null;
}

export interface RuleDetailDto {
  ruleCode: string;
  ruleSet: RuleSet;
  ruleName: string;
  ruleGroup: RuleGroup;
  scope: string;
  schema: ConditionSchema;
  active: RuleVersionDto | null;
  draft: RuleVersionDto | null;
  versions: RuleVersionDto[];
  /**
   * Học kỳ để chạy thử, đúng bộ luật: bộ 3 = học kỳ chạy lại (mốc = hết tuần đang chạy lại),
   * bộ 2 = học kỳ thường (mặc định học kỳ hiện tại).
   */
  terms: { termId: string; termName: string; isCurrent: boolean; replayWeek: number | null }[];
  /** Chỉ DEMO_MODE=true mới chọn được mốc dữ liệu trong quá khứ (docs/rules/06); bộ 3 không chọn. */
  canChooseAsOf: boolean;
}

/** Zod của `condition` → JSON Schema rút gọn cho form tự sinh. */
function conditionSchemaOf(ruleCode: string, ruleSet: RuleSet): ConditionSchema | null {
  const schema =
    ruleCode === RISK_SCORE_RULE_CODE
      ? riskScoreSchemaOf(ruleSet)
      : getRuleSpec(ruleCode, ruleSet)?.conditionSchema;
  // toJSONSchema trả object có prototype lạ → sao chép thành dữ liệu thuần trước khi đưa xuống Client.
  return schema
    ? (JSON.parse(JSON.stringify(z.toJSONSchema(schema, { io: 'input' }))) as ConditionSchema)
    : null;
}

/** Bộ của mã luật: RISK-SCORE có ở cả 2 bộ. */
const setsOf = (ruleCode: string): RuleSet[] =>
  ruleCode === RISK_SCORE_RULE_CODE ? [...RULE_SETS] : ruleSetsOf(ruleCode);

function toVersionDto(v: RuleVersion): RuleVersionDto {
  return {
    id: v.id,
    version: v.version,
    status: v.status,
    severity: v.severity,
    // jsonb đã là dữ liệu JSON thuần — sao chép để chắc chắn không mang prototype lạ.
    condition: JSON.parse(JSON.stringify(v.condition)) as ConditionValue,
    configuredBy: v.configuredBy,
    effectiveFrom: v.effectiveFrom.toISOString(),
    effectiveTo: v.effectiveTo?.toISOString() ?? null,
    lastDryRunAt: v.lastDryRunAt?.toISOString() ?? null,
  };
}

/**
 * Luật của 2 bộ (bộ 3 trước) + RISK-SCORE mỗi bộ, kèm phiên bản đang áp dụng, theo thứ tự xử lý
 * (`priority`). Tên luật lấy theo định nghĩa của bộ (luật dùng chung mã có thể khác tên).
 */
export async function listRules(): Promise<RuleListItemDto[]> {
  const ds = await getDataSource();
  const [rules, versions] = await Promise.all([
    ds.getRepository(Rule).find({ order: { priority: 'ASC', ruleCode: 'ASC' } }),
    ds.getRepository(RuleVersion).find({
      select: {
        ruleCode: true,
        ruleSet: true,
        version: true,
        status: true,
        severity: true,
        effectiveFrom: true,
      },
      where: [{ status: RuleStatus.ACTIVE }, { status: RuleStatus.DRAFT }],
    }),
  ]);
  // Thứ tự theo `priority` của định nghĩa luật trong từng bộ (luật dùng chung mã có thứ tự khác nhau).
  const priorityOf = (r: Rule, ruleSet: RuleSet) =>
    getRuleSpec(r.ruleCode, ruleSet)?.meta.priority ?? r.priority;
  return RULE_SETS.flatMap((ruleSet) =>
    rules
      .filter((r) => setsOf(r.ruleCode).includes(ruleSet))
      .sort((a, b) => priorityOf(a, ruleSet) - priorityOf(b, ruleSet))
      .map((r) => {
        const mine = versions.filter((v) => v.ruleCode === r.ruleCode && v.ruleSet === ruleSet);
        const active = mine.find((v) => v.status === RuleStatus.ACTIVE);
        return {
          ruleCode: r.ruleCode,
          ruleSet,
          ruleName: getRuleSpec(r.ruleCode, ruleSet)?.meta.ruleName ?? r.ruleName,
          ruleGroup: r.ruleGroup,
          scope: r.scope,
          activeVersion: active?.version ?? null,
          activeSeverity: active?.severity ?? null,
          activeSince: active?.effectiveFrom.toISOString() ?? null,
          hasDraft: mine.some((v) => v.status === RuleStatus.DRAFT),
        };
      }),
  );
}

/** Số luật mỗi bộ (không tính RISK-SCORE) — cho mô tả trang. */
export const ruleCountOf = (ruleSet: RuleSet) => listRuleSpecs(ruleSet).length;

/** Chi tiết 1 luật trong 1 bộ; không ghi bộ → bộ duy nhất có luật (dùng chung mã → bộ 2). */
export async function getRuleDetail(
  ruleCode: string,
  requestedSet?: RuleSet,
): Promise<RuleDetailDto | null> {
  const sets = setsOf(ruleCode);
  const ruleSet = requestedSet ?? (sets.includes('V2') ? 'V2' : sets[0]);
  if (!ruleSet || !sets.includes(ruleSet)) return null;
  const ds = await getDataSource();
  const rule = await ds.getRepository(Rule).findOneBy({ ruleCode });
  const schema = conditionSchemaOf(ruleCode, ruleSet);
  if (!rule || !schema) return null;
  const [versions, terms] = await Promise.all([
    ds
      .getRepository(RuleVersion)
      .find({ where: { ruleCode, ruleSet }, order: { version: 'DESC' } }),
    ds.getRepository(Term).find({
      select: {
        termId: true,
        termName: true,
        isCurrent: true,
        startDate: true,
        isReplay: true,
        replayWeek: true,
      },
      where: { isReplay: ruleSet === 'V3' },
      order: { isCurrent: 'DESC', startDate: 'DESC' },
      take: 50,
    }),
  ]);
  const dtos = versions.map(toVersionDto);
  return {
    ruleCode: rule.ruleCode,
    ruleSet,
    ruleName: getRuleSpec(ruleCode, ruleSet)?.meta.ruleName ?? rule.ruleName,
    ruleGroup: rule.ruleGroup,
    scope: rule.scope,
    schema,
    active: dtos.find((v) => v.status === RuleStatus.ACTIVE) ?? null,
    draft: dtos.find((v) => v.status === RuleStatus.DRAFT) ?? null,
    versions: dtos,
    terms: terms.map((t) => ({
      termId: t.termId,
      termName: t.termName,
      isCurrent: t.isCurrent,
      replayWeek: t.replayWeek,
    })),
    canChooseAsOf: ruleSet === 'V2' && getEnv().DEMO_MODE,
  };
}
