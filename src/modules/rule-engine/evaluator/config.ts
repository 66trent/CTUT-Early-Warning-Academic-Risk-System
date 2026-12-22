import { z } from 'zod';

/** Mã Rule cấu hình chung — trọng số RiskScore + tham số dữ liệu dùng chung (docs/rules/08). */
export const RISK_SCORE_RULE_CODE = 'RISK-SCORE';

const weight = z.number().min(0).max(100);

/**
 * `condition` của `RISK-SCORE` (docs/rules/08, mục "Tham số dùng chung"): trọng số
 * 3 nhóm (điểm danh · bài · truy cập) + tham số dữ liệu dùng chung cho nhiều luật. Độ mới điểm danh
 * tính theo BUỔI.
 */
export const riskScoreConfigSchema = z
  .object({
    weights: z.object({ attendance: weight, lms: weight, engagement: weight }),
    attendance: z.object({
      /** Buổi đã học chưa điểm danh: chờ trong số giờ này, quá thì là buổi bỏ sót. */
      takeGraceHours: z.number().int().min(1).max(720),
      /** Bỏ sót + nghi lỗi vượt tỷ lệ này (%) số buổi đã học quá hạn chờ → điểm danh quá hạn. */
      maxUntakenPercent: z.number().int().min(1).max(100),
      /** Điểm ưu tiên: tính cả vắng có phép. */
      countExcused: z.boolean(),
      /** Tỷ lệ vắng ứng với rủi ro tối đa (= ngưỡng cấm thi 20%). */
      normalizer: z.number().gt(0).max(1),
    }),
    lms: z.object({
      /** Lớp học phần có ít hơn số bài này cả học kỳ → nhóm bài không áp dụng; em có ít hơn số bài đến hạn này → chưa đủ dữ liệu. */
      minDueActivities: z.number().int().min(1).max(20),
      /** Trắc nghiệm không có hạn: đến hạn khi tỷ lệ sinh viên của lớp đã nộp từ mức này (0–1)… */
      participationThreshold: z.number().gt(0).max(1),
      /** …và đã qua số ngày này kể từ lượt làm đầu tiên của lớp. */
      graceDays: z.number().int().min(0).max(60),
    }),
    engagement: z.object({
      /** Số buổi chưa có hoạt động học ứng với rủi ro tối đa. */
      normalizerSessions: z.number().int().min(1).max(20),
      /** Nhật ký phủ tới trước mốc tính quá số ngày này → truy cập quá hạn. */
      logLagDays: z.number().int().min(0).max(30),
    }),
  })
  .refine((c) => c.weights.attendance + c.weights.lms + c.weights.engagement > 0, {
    message: 'Tổng trọng số phải lớn hơn 0.',
  });

export type RiskScoreConfig = z.infer<typeof riskScoreConfigSchema>;

export const DEFAULT_RISK_SCORE_CONFIG: RiskScoreConfig = {
  weights: { attendance: 0.4, lms: 0.4, engagement: 0.2 },
  attendance: { takeGraceHours: 48, maxUntakenPercent: 30, countExcused: true, normalizer: 0.2 },
  lms: { minDueActivities: 2, participationThreshold: 0.5, graceDays: 3 },
  engagement: { normalizerSessions: 3, logLagDays: 1 },
};
