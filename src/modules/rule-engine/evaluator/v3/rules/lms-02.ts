import { z } from 'zod';
import { LmsActivityType, RuleGroup, Severity } from '@/db/enums';
import { formatPercent, severitySchema, vnDateKey } from '../../helpers';
import { basisPoints } from '../measures';
import { type ActivityFact, type EnrollmentFactsV3, type RuleV3 } from '../types';

const conditionSchema = z.object({
  /** Số bài có điểm gần nhất cần xét (`k`). */
  recentCount: z.number().int().min(1).max(10),
  /** Trung bình dưới mức này (% điểm tối đa) thì báo. */
  thresholdPercent: z.number().int().min(1).max(100),
  severity: severitySchema,
});
export type Lms02V3Condition = z.infer<typeof conditionSchema>;

export interface GradedActivity {
  fact: ActivityFact;
  points: number;
  /** Mốc xếp thứ tự: hạn của em, bài không hạn thì lúc có điểm. */
  orderAt: Date;
}

/**
 * Bài có điểm dùng được tại asOf (docs/rules/08 "Thời điểm tính"): em đã nộp, điểm có lúc chấm
 * `≤ asOf` (trắc nghiệm: lúc nộp lượt cuối), có điểm tối đa > 0. Điểm không rõ lúc chấm hoặc thiếu
 * điểm tối đa bị bỏ (kiểm tra chất lượng ghi ở cấp lớp học phần).
 */
export function gradedActivities(facts: EnrollmentFactsV3, asOf: Date): GradedActivity[] {
  const grades = new Map(facts.input.grades.map((g) => [g.activityId, g]));
  const graded: GradedActivity[] = [];
  for (const fact of facts.lms.activities) {
    const g = grades.get(fact.activity.activityId);
    if (!g || fact.submittedAt === null || !g.gradedAt || g.gradedAt > asOf) continue;
    const max = g.maxScore ?? fact.activity.maxScore;
    if (!max || max <= 0) continue;
    graded.push({ fact, points: basisPoints(g.score, max), orderAt: fact.dueAt ?? g.gradedAt });
  }
  return graded.sort(
    (a, b) =>
      a.orderAt.getTime() - b.orderAt.getTime() ||
      a.fact.activity.activityKey.localeCompare(b.fact.activity.activityKey),
  );
}

/**
 * LMS-02 — Điểm bài thấp (docs/rules/08 bản 3): `k` bài có điểm gần nhất, mọi loại bài có điểm;
 * `Σp < thresholdPercent × 100 × k` (phần vạn nguyên). Chưa đủ `k` bài có điểm → không xét.
 */
export const lms02V3: RuleV3<Lms02V3Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'LMS-02',
    ruleName: 'Điểm bài thấp',
    ruleGroup: RuleGroup.LMS,
    scope: 'PER_COURSE',
    priority: 22,
    signal: 'LMS',
    requires: 'LMS',
  },
  conditionSchema,
  defaultCondition: { recentCount: 3, thresholdPercent: 50, severity: Severity.MEDIUM },
  maxSeverity: (c) => c.severity,

  evaluate({ facts, asOf }, c) {
    const recent = gradedActivities(facts, asOf).slice(-c.recentCount);
    if (recent.length < c.recentCount) return { hit: null };
    const sum = recent.reduce((s, g) => s + g.points, 0);
    if (sum >= c.thresholdPercent * 100 * c.recentCount) return { hit: null };
    const quizzes = recent.filter((g) => g.fact.activity.activityType === LmsActivityType.QUIZ);
    return {
      hit: {
        severity: c.severity,
        reason: `Điểm trung bình ${c.recentCount} bài gần nhất ${formatPercent(sum / c.recentCount / 10000)}.`,
        inputSnapshot: {
          asOf: vnDateKey(asOf),
          recentCount: c.recentCount,
          sumBasisPoints: sum,
          quizzes: quizzes.length,
          activities: recent.map((g) => g.fact.activity.activityKey).join(' ; '),
        },
      },
    };
  },
};
