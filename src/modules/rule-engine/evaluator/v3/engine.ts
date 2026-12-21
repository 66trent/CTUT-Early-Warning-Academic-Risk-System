import { DataStatus } from '@/db/enums';
import { type StudentEvaluation } from '../engine';
import { type ActiveRule, type TriggerOutput } from '../types';
import { type RiskScoreConfigV3 } from './config';
import { buildEnrollmentFactsV3 } from './facts';
import { computeRiskScoreV3 } from './risk-score';
import { RULES_V3 } from './rules';
import { type EnrollmentFactsV3, type PriorHitV3, type RuleV3, type StudentInputV3 } from './types';

export interface EvaluationContextV3 {
  asOf: Date;
  /** Phiên bản ACTIVE (bộ luật 3) của từng luật. Luật không có thì không chạy. */
  activeRules: ReadonlyMap<string, ActiveRule>;
  config: RiskScoreConfigV3;
  /** Chỉ chạy luật của học phần này. */
  courseId?: string | null;
}

/** Ngoại lệ bước 3: nhóm dữ liệu luật cần phải AVAILABLE; ENG-* cần thêm lịch buổi. */
function dataReady(rule: RuleV3<unknown>, f: EnrollmentFactsV3): boolean {
  switch (rule.meta.requires) {
    case 'ATTENDANCE':
      return f.attendance.status === DataStatus.AVAILABLE;
    case 'LMS':
      return f.lms.status === DataStatus.AVAILABLE;
    case 'ENGAGEMENT':
      return f.engagement.status === DataStatus.AVAILABLE && f.engagement.hasSchedule;
    default:
      return true;
  }
}

/** Điều kiện đang áp dụng theo mã luật (luật định nghĩa theo luật khác đọc ở đây). */
export const activeConditions = (rules: ReadonlyMap<string, ActiveRule>) =>
  new Map([...rules].map(([code, r]) => [code, r.condition]));

/** Bước 6 cho 1 Enrollment: luật BASE rồi COMB-01 trên kết quả vừa có. */
function evaluateEnrollment(
  facts: EnrollmentFactsV3,
  ctx: EvaluationContextV3,
  conditions: ReadonlyMap<string, unknown>,
): TriggerOutput[] {
  const triggers: TriggerOutput[] = [];
  const priorHits: PriorHitV3[] = [];
  for (const stage of ['BASE', 'COMBINED'] as const) {
    for (const rule of RULES_V3.filter((r) => r.stage === stage)) {
      const active = ctx.activeRules.get(rule.meta.ruleCode);
      if (!active || !dataReady(rule, facts)) continue;
      const outcome = rule.evaluate(
        { facts, asOf: ctx.asOf, config: ctx.config, priorHits, conditions },
        active.condition,
      );
      if (!outcome.hit) continue;
      triggers.push({
        ...outcome.hit,
        ruleCode: rule.meta.ruleCode,
        ruleVersionId: active.ruleVersionId,
        scopeId: facts.input.courseId,
      });
      priorHits.push({
        ruleCode: rule.meta.ruleCode,
        signal: rule.meta.signal,
        severity: outcome.hit.severity,
      });
    }
  }
  return triggers;
}

/**
 * Đánh giá 1 sinh viên × học kỳ theo bộ luật 3 (docs/rules/08 bản 3, bước 1–6; bước 7–10 ở module
 * alerts). Hàm thuần. Kiểm tra chất lượng tính theo lớp học phần (`sectionQuality`), không theo em.
 */
export function evaluateStudentV3(
  input: StudentInputV3,
  ctx: EvaluationContextV3,
): StudentEvaluation {
  const facts = input.enrollments.map((e) => buildEnrollmentFactsV3(e, ctx.asOf, ctx.config));
  const riskScore = computeRiskScoreV3(facts, ctx.config);
  const triggers: TriggerOutput[] = [];
  const active = facts.filter(
    (f) => !f.input.withdrawn && (!ctx.courseId || f.input.courseId === ctx.courseId),
  );
  const conditions = activeConditions(ctx.activeRules);
  for (const f of active) triggers.push(...evaluateEnrollment(f, ctx, conditions));
  // Dữ liệu quá hạn ≠ hết dấu hiệu: giữ dấu hiệu điểm danh / truy cập cũ của học phần đó (docs/rules/08).
  const stale = (pick: (f: EnrollmentFactsV3) => DataStatus) =>
    active.filter((f) => pick(f) === DataStatus.STALE).map((f) => f.input.courseId);
  return {
    studentId: input.studentId,
    triggers,
    riskScore,
    warnings: [],
    staleScopes: stale((f) => f.attendance.status),
    staleEngagementScopes: stale((f) => f.engagement.status),
  };
}
