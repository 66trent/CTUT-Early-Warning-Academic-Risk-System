import { z } from 'zod';
import { getDataSource } from '@/db/data-source';
import { RuleVersion } from '@/db/entities/rule-version.entity';
import { Rule } from '@/db/entities/rule.entity';
import { Term } from '@/db/entities/term.entity';
import { type RuleGroup, RuleStatus, type Severity } from '@/db/enums';
import { getEnv } from '@/lib/env';
import { type ConditionSchema, type ConditionValue } from '../condition-schema';
import { RISK_SCORE_RULE_CODE, riskScoreConfigSchema } from '../evaluator/config';
import { getRuleDefinition } from '../evaluator/rules';

export interface RuleListItemDto {
  ruleCode: string;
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
  ruleName: string;
  ruleGroup: RuleGroup;
  scope: string;
  schema: ConditionSchema;
  active: RuleVersionDto | null;
  draft: RuleVersionDto | null;
  versions: RuleVersionDto[];
  /** Học kỳ để chạy thử (học kỳ hiện tại trước); học kỳ chạy lại dùng mốc hết tuần đang chạy lại. */
  terms: { termId: string; termName: string; isCurrent: boolean; replayWeek: number | null }[];
  /** Chỉ DEMO_MODE=true mới chọn được mốc dữ liệu trong quá khứ (docs/rules/06). */
  canChooseAsOf: boolean;
}

/** Zod của `condition` → JSON Schema rút gọn cho form tự sinh. */
function conditionSchemaOf(ruleCode: string): ConditionSchema | null {
  const schema =
    ruleCode === RISK_SCORE_RULE_CODE
      ? riskScoreConfigSchema
      : getRuleDefinition(ruleCode)?.conditionSchema;
  // toJSONSchema trả object có prototype lạ → sao chép thành dữ liệu thuần trước khi đưa xuống Client.
  return schema
    ? (JSON.parse(JSON.stringify(z.toJSONSchema(schema, { io: 'input' }))) as ConditionSchema)
    : null;
}

const isReadable = (ruleCode: string, condition: unknown): boolean =>
  (ruleCode === RISK_SCORE_RULE_CODE
    ? riskScoreConfigSchema
    : getRuleDefinition(ruleCode)?.conditionSchema
  )?.safeParse(condition).success ?? false;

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

/** 14 luật + RISK-SCORE kèm phiên bản đang áp dụng, theo thứ tự xử lý (`priority`). */
export async function listRules(): Promise<RuleListItemDto[]> {
  const ds = await getDataSource();
  const [rules, versions] = await Promise.all([
    ds.getRepository(Rule).find({
      where: { status: RuleStatus.ACTIVE },
      order: { priority: 'ASC', ruleCode: 'ASC' },
    }),
    ds.getRepository(RuleVersion).find({
      select: { ruleCode: true, version: true, status: true, severity: true, effectiveFrom: true },
      where: [{ status: RuleStatus.ACTIVE }, { status: RuleStatus.DRAFT }],
    }),
  ]);
  return rules.map((r) => {
    const mine = versions.filter((v) => v.ruleCode === r.ruleCode);
    const active = mine.find((v) => v.status === RuleStatus.ACTIVE);
    return {
      ruleCode: r.ruleCode,
      ruleName: r.ruleName,
      ruleGroup: r.ruleGroup,
      scope: r.scope,
      activeVersion: active?.version ?? null,
      activeSeverity: active?.severity ?? null,
      activeSince: active?.effectiveFrom.toISOString() ?? null,
      hasDraft: mine.some((v) => v.status === RuleStatus.DRAFT),
    };
  });
}

/** Chi tiết 1 luật. Luật đã ngừng dùng (không còn định nghĩa trong code) → null. */
export async function getRuleDetail(ruleCode: string): Promise<RuleDetailDto | null> {
  const ds = await getDataSource();
  const rule = await ds.getRepository(Rule).findOneBy({ ruleCode });
  const schema = conditionSchemaOf(ruleCode);
  if (!rule || !schema) return null;
  const [versions, terms] = await Promise.all([
    ds.getRepository(RuleVersion).find({ where: { ruleCode }, order: { version: 'DESC' } }),
    ds.getRepository(Term).find({
      select: { termId: true, termName: true, isCurrent: true, startDate: true, replayWeek: true },
      order: { isCurrent: 'DESC', startDate: 'DESC' },
      take: 50,
    }),
  ]);
  // Phiên bản của bộ luật cũ (cấu trúc `condition` khác) không còn hiển thị được trên form hiện tại.
  const readable = versions.filter((v) => isReadable(ruleCode, v.condition));
  const dtos = readable.map(toVersionDto);
  return {
    ruleCode: rule.ruleCode,
    ruleName: rule.ruleName,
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
    canChooseAsOf: getEnv().DEMO_MODE,
  };
}
