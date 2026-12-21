import { type EntityManager } from 'typeorm';
import { RuleVersion } from '@/db/entities/rule-version.entity';
import { Rule } from '@/db/entities/rule.entity';
import { RuleGroup, RuleStatus, Severity } from '@/db/enums';
import { writeAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { RISK_SCORE_RULE_CODE, type RiskScoreConfig } from '../evaluator/config';
import {
  defaultRiskScoreOf,
  getRuleSpec,
  listRuleSpecs,
  RULE_SETS,
  type RuleSet,
  riskScoreSchemaOf,
} from '../evaluator/rule-sets';
import { type ActiveRule } from '../evaluator/types';
import { type RiskScoreConfigV3 } from '../evaluator/v3/config';

/** Bộ luật ACTIVE đã nạp cho 1 lần chạy (bộ luật 2). */
export interface ActiveRuleSet {
  activeRules: Map<string, ActiveRule>;
  config: RiskScoreConfig;
  configVersionId: string;
}

/** Bộ luật ACTIVE đã nạp cho 1 lần chạy (bộ luật 3). */
export interface ActiveRuleSetV3 {
  activeRules: Map<string, ActiveRule>;
  config: RiskScoreConfigV3;
  configVersionId: string;
}

/** Hành động mặc định khi luật kích hoạt (docs/rules/06): LOW chỉ trong ứng dụng. */
const actionFor = (severity: Severity) => ({
  channels: severity === Severity.LOW ? ['IN_APP'] : ['IN_APP', 'EMAIL'],
});

/** Kiểm tra `condition` theo Zod của luật (hoặc của RISK-SCORE) trong 1 bộ luật. Ném AppError nếu sai. */
export function parseCondition(
  ruleCode: string,
  condition: unknown,
  ruleSet: RuleSet = 'V2',
): unknown {
  const schema =
    ruleCode === RISK_SCORE_RULE_CODE
      ? riskScoreSchemaOf(ruleSet)
      : getRuleSpec(ruleCode, ruleSet)?.conditionSchema;
  if (!schema) throw new AppError('RULE_NOT_FOUND', `Không có luật ${ruleCode}.`);
  const parsed = schema.safeParse(condition);
  if (!parsed.success) {
    throw new AppError(
      'INVALID_CONDITION',
      `Cấu hình ${ruleCode} chưa hợp lệ: ${parsed.error.issues[0]?.message ?? 'sai cấu trúc'}.`,
    );
  }
  return parsed.data;
}

function severityOf(ruleCode: string, condition: unknown, ruleSet: RuleSet): Severity {
  const def = getRuleSpec(ruleCode, ruleSet);
  return def ? def.maxSeverity(condition) : Severity.LOW;
}

/** Phiên bản ACTIVE của 1 bộ luật: luật có định nghĩa trong bộ + `condition` thô của RISK-SCORE. */
async function loadActiveVersions(em: EntityManager, ruleSet: RuleSet) {
  const versions = await em.find(RuleVersion, { where: { status: RuleStatus.ACTIVE, ruleSet } });
  const activeRules = new Map<string, ActiveRule>();
  let config: RuleVersion | null = null;
  for (const v of versions) {
    if (v.ruleCode === RISK_SCORE_RULE_CODE) config = v;
    else if (getRuleSpec(v.ruleCode, ruleSet)) {
      activeRules.set(v.ruleCode, {
        ruleVersionId: v.id,
        condition: parseCondition(v.ruleCode, v.condition, ruleSet),
      });
    }
  }
  if (!config) {
    throw new AppError(
      'RULES_NOT_SEEDED',
      'Chưa có cấu hình điểm ưu tiên. Liên hệ người cài đặt hệ thống.',
    );
  }
  return {
    activeRules,
    config: parseCondition(RISK_SCORE_RULE_CODE, config.condition, ruleSet),
    configVersionId: config.id,
  };
}

/** Nạp phiên bản ACTIVE bộ luật 2 (12 luật + RISK-SCORE) — học kỳ thường (docs/rules/11). */
export async function loadActiveRuleSet(em: EntityManager): Promise<ActiveRuleSet> {
  const loaded = await loadActiveVersions(em, 'V2');
  return { ...loaded, config: loaded.config as RiskScoreConfig };
}

/** Nạp phiên bản ACTIVE bộ luật 3 (14 luật + RISK-SCORE) — học kỳ chạy lại (docs/rules/08 bản 3). */
export async function loadActiveRuleSetV3(em: EntityManager): Promise<ActiveRuleSetV3> {
  const loaded = await loadActiveVersions(em, 'V3');
  return { ...loaded, config: loaded.config as RiskScoreConfigV3 };
}

const RISK_SCORE_META = {
  ruleCode: RISK_SCORE_RULE_CODE,
  ruleName: 'Cấu hình RiskScore và tham số dữ liệu chung',
  ruleGroup: RuleGroup.RISK_SCORE,
  scope: 'PER_STUDENT',
  priority: 0,
};

/** Luật + RISK-SCORE của 1 bộ với ngưỡng mặc định. */
const seedEntries = (ruleSet: RuleSet) => [
  ...listRuleSpecs(ruleSet).map((r) => ({ meta: r.meta, condition: r.defaultCondition })),
  { meta: RISK_SCORE_META, condition: defaultRiskScoreOf(ruleSet) },
];

/**
 * Seed 2 bộ luật (bộ 2: 12 luật, bộ 3: 14 luật) + RISK-SCORE mỗi bộ với ngưỡng mặc định của
 * docs/rules/08 (idempotent: (luật, bộ) đã có phiên bản thì giữ nguyên). Phiên bản mới ACTIVE,
 * `lastDryRunAt` = lúc seed (docs/rules/11). Tên luật dùng chung mã lấy theo bộ 3 (cùng nghĩa).
 */
export async function seedRules(em: EntityManager, actorId: string): Promise<number> {
  const now = new Date();
  let created = 0;
  for (const ruleSet of [...RULE_SETS].reverse()) {
    for (const { meta, condition } of seedEntries(ruleSet)) {
      const insert = em.createQueryBuilder().insert().into(Rule).values({
        ruleCode: meta.ruleCode,
        ruleName: meta.ruleName,
        ruleGroup: meta.ruleGroup,
        scope: meta.scope,
        priority: meta.priority,
        // 0 = tắt: cảnh báo mở lại theo dấu hiệu mới/nặng hơn, không theo thời gian (docs/rules/08).
        cooldown: 0,
        status: RuleStatus.ACTIVE,
      });
      await (
        ruleSet === 'V3' ? insert.orUpdate(['rule_name'], ['rule_code']) : insert.orIgnore()
      ).execute();
      if (await em.existsBy(RuleVersion, { ruleCode: meta.ruleCode, ruleSet })) continue;
      const latest = await em.findOne(RuleVersion, {
        where: { ruleCode: meta.ruleCode },
        order: { version: 'DESC' },
      });
      const severity = severityOf(meta.ruleCode, condition, ruleSet);
      await em.insert(RuleVersion, {
        ruleCode: meta.ruleCode,
        version: (latest?.version ?? 0) + 1,
        ruleSet,
        condition: parseCondition(meta.ruleCode, condition, ruleSet) as object,
        severity,
        action: actionFor(severity),
        effectiveFrom: now,
        effectiveTo: null,
        status: RuleStatus.ACTIVE,
        configuredBy: actorId,
        lastDryRunAt: now,
      });
      created += 1;
    }
  }
  return created;
}

/** Sửa ngưỡng = tạo phiên bản mới DRAFT trong 1 bộ luật (không ghi đè). Có Audit Log. */
export async function createRuleVersion(
  em: EntityManager,
  ruleCode: string,
  condition: unknown,
  actorId: string,
  ruleSet: RuleSet = 'V2',
): Promise<RuleVersion> {
  const parsed = parseCondition(ruleCode, condition, ruleSet) as object;
  const latest = await em.findOne(RuleVersion, {
    where: { ruleCode },
    order: { version: 'DESC' },
    lock: { mode: 'pessimistic_write' },
  });
  // Mỗi (luật, bộ) tối đa 1 bản nháp — tránh nhầm bản nào đã chạy thử.
  if (await em.existsBy(RuleVersion, { ruleCode, ruleSet, status: RuleStatus.DRAFT })) {
    throw new AppError(
      'DRAFT_EXISTS',
      'Luật này đang có bản nháp, kích hoạt hoặc bỏ bản nháp trước.',
    );
  }
  const severity = severityOf(ruleCode, parsed, ruleSet);
  const version = em.create(RuleVersion, {
    ruleCode,
    version: (latest?.version ?? 0) + 1,
    ruleSet,
    condition: parsed,
    severity,
    action: actionFor(severity),
    effectiveFrom: new Date(),
    effectiveTo: null,
    status: RuleStatus.DRAFT,
    configuredBy: actorId,
    lastDryRunAt: null,
  });
  await em.insert(RuleVersion, version);
  await writeAuditLog(
    {
      actorId,
      action: 'RULE_VERSION_CREATED',
      targetType: 'RuleVersion',
      targetId: version.id,
      detail: { ruleCode, ruleSet, version: version.version, condition: parsed },
    },
    em,
  );
  return version;
}

/** Bỏ bản nháp → ARCHIVED (giữ lại làm lịch sử, không xóa). Có Audit Log. */
export async function discardRuleVersion(
  em: EntityManager,
  versionId: string,
  actorId: string,
): Promise<void> {
  const version = await em.findOne(RuleVersion, {
    where: { id: versionId },
    lock: { mode: 'pessimistic_write' },
  });
  if (!version) throw new AppError('RULE_VERSION_NOT_FOUND', 'Không tìm thấy phiên bản luật.');
  if (version.status !== RuleStatus.DRAFT) {
    throw new AppError('INVALID_STATUS', 'Chỉ bỏ được phiên bản nháp.');
  }
  await em.update(RuleVersion, { id: versionId }, { status: RuleStatus.ARCHIVED });
  await writeAuditLog(
    {
      actorId,
      action: 'RULE_VERSION_DISCARDED',
      targetType: 'RuleVersion',
      targetId: versionId,
      detail: { ruleCode: version.ruleCode, version: version.version },
    },
    em,
  );
}

/**
 * Kích hoạt phiên bản DRAFT đã chạy thử: phiên bản ACTIVE cũ → INACTIVE (`effectiveTo` = lúc
 * này), phiên bản mới → ACTIVE, trong 1 transaction. Chưa chạy thử → từ chối (docs/rules/11).
 */
export async function activateRuleVersion(
  em: EntityManager,
  versionId: string,
  actorId: string,
): Promise<void> {
  const version = await em.findOne(RuleVersion, {
    where: { id: versionId },
    lock: { mode: 'pessimistic_write' },
  });
  if (!version) throw new AppError('RULE_VERSION_NOT_FOUND', 'Không tìm thấy phiên bản luật.');
  if (version.status !== RuleStatus.DRAFT) {
    throw new AppError('INVALID_STATUS', 'Chỉ kích hoạt được phiên bản nháp.');
  }
  if (!version.lastDryRunAt) {
    throw new AppError('DRY_RUN_REQUIRED', 'Hãy chạy thử phiên bản này trước khi kích hoạt.');
  }
  const now = new Date();
  await em.update(
    RuleVersion,
    { ruleCode: version.ruleCode, ruleSet: version.ruleSet, status: RuleStatus.ACTIVE },
    { status: RuleStatus.INACTIVE, effectiveTo: now },
  );
  await em.update(
    RuleVersion,
    { id: versionId },
    { status: RuleStatus.ACTIVE, effectiveFrom: now, effectiveTo: null },
  );
  await writeAuditLog(
    {
      actorId,
      action: 'RULE_ACTIVATED',
      targetType: 'RuleVersion',
      targetId: versionId,
      detail: { ruleCode: version.ruleCode, ruleSet: version.ruleSet, version: version.version },
    },
    em,
  );
}
