import { DataStatus } from '@/db/enums';
import { type ActiveRule, type TriggerOutput } from './types';
import { type RiskScoreConfig } from './config';
import { buildEnrollmentFacts } from './facts';
import { computeRiskScore, type RiskScoreResult } from './risk-score';
import { RULES } from './rules';
import {
  type EnrollmentFacts,
  type PriorHit,
  type RuleDefinition,
  type StudentInput,
} from './types';

export interface StudentEvaluation {
  studentId: string;
  triggers: TriggerOutput[];
  riskScore: RiskScoreResult;
  /**
   * Học phần đang học có điểm danh QUÁ HẠN (STALE) tại asOf: luật điểm danh không chạy được — dấu
   * hiệu điểm danh cũ của học phần này được GIỮ, không coi là đã hết (docs/rules/08, chốt 2026-10-15).
   */
  staleScopes: string[];
  /** Học phần có truy cập QUÁ HẠN — giữ dấu hiệu ENG-* / COMB-* cũ (docs/rules/08). */
  staleEngagementScopes: string[];
}

export interface EvaluationContext {
  asOf: Date;
  /** Phiên bản ACTIVE của từng luật. Luật không có thì không chạy. */
  activeRules: ReadonlyMap<string, ActiveRule>;
  config: RiskScoreConfig;
  /** Chỉ chạy luật của học phần này. */
  courseId?: string | null;
}

/** Ngoại lệ bước 3: nhóm dữ liệu luật cần phải AVAILABLE; ENG-* cần thêm lịch buổi. */
function dataReady(rule: RuleDefinition<unknown>, f: EnrollmentFacts): boolean {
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
  facts: EnrollmentFacts,
  ctx: EvaluationContext,
  conditions: ReadonlyMap<string, unknown>,
): TriggerOutput[] {
  const triggers: TriggerOutput[] = [];
  const priorHits: PriorHit[] = [];
  for (const stage of ['BASE', 'COMBINED'] as const) {
    for (const rule of RULES.filter((r) => r.stage === stage)) {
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
 * Đánh giá 1 sinh viên × học kỳ (docs/rules/08, bước 1–6; bước 7–10 ở module
 * alerts). Hàm thuần. Kiểm tra chất lượng tính theo lớp học phần (`sectionQuality`), không theo em.
 */
export function evaluateStudent(input: StudentInput, ctx: EvaluationContext): StudentEvaluation {
  const facts = input.enrollments.map((e) => buildEnrollmentFacts(e, ctx.asOf, ctx.config));
  const riskScore = computeRiskScore(facts, ctx.config);
  const triggers: TriggerOutput[] = [];
  const active = facts.filter(
    (f) => !f.input.withdrawn && (!ctx.courseId || f.input.courseId === ctx.courseId),
  );
  const conditions = activeConditions(ctx.activeRules);
  for (const f of active) triggers.push(...evaluateEnrollment(f, ctx, conditions));
  // Dữ liệu quá hạn ≠ hết dấu hiệu: giữ dấu hiệu điểm danh / truy cập cũ của học phần đó (docs/rules/08).
  const stale = (pick: (f: EnrollmentFacts) => DataStatus) =>
    active.filter((f) => pick(f) === DataStatus.STALE).map((f) => f.input.courseId);
  return {
    studentId: input.studentId,
    triggers,
    riskScore,
    staleScopes: stale((f) => f.attendance.status),
    staleEngagementScopes: stale((f) => f.engagement.status),
  };
}
