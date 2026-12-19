import { z } from 'zod';
import {
  AlertStatus,
  ConfidentialityLevel,
  INTERVENTION_STATUSES,
  InterventionType,
} from '@/db/enums';
import {
  STUDENT_EMAIL_BULK_LIMIT,
  STUDENT_MESSAGE_MAX,
  STUDENT_MESSAGE_MIN,
} from '../services/student-email-template';

export const alertIdSchema = z.object({ alertId: z.uuid() });
export const triggerIdSchema = z.object({ triggerId: z.uuid() });
export const termIdSchema = z.object({ termId: z.string().trim().min(1).max(10) });

/** Lời nhắn gửi sinh viên (Phase 12) — văn bản thuần, tự điền sẵn, Cố vấn học tập sửa được. */
const studentMessage = z
  .string()
  .trim()
  .min(STUDENT_MESSAGE_MIN, `Lời nhắn ít nhất ${STUDENT_MESSAGE_MIN} ký tự.`)
  .max(
    STUDENT_MESSAGE_MAX,
    `Lời nhắn tối đa ${STUDENT_MESSAGE_MAX.toLocaleString('vi-VN')} ký tự.`,
  );

/** Xác nhận cảnh báo, kèm gửi email cho sinh viên khi có `message`. */
export const acknowledgeAlertSchema = z.object({
  alertId: z.uuid(),
  message: studentMessage.nullable(),
});

export const studentEmailSchema = z.object({
  alertId: z.uuid(),
  message: studentMessage,
  /** Đã gửi trước đó và Cố vấn học tập xác nhận gửi lại. */
  force: z.boolean().default(false),
});

export const bulkStudentEmailSchema = z.object({
  alertIds: z
    .array(z.uuid())
    .min(1, 'Chọn ít nhất 1 cảnh báo.')
    .max(STUDENT_EMAIL_BULK_LIMIT, `Mỗi lần gửi tối đa ${STUDENT_EMAIL_BULK_LIMIT} thư.`),
});

export const changeAlertStatusSchema = z.object({
  alertId: z.uuid(),
  toStatus: z.enum(AlertStatus),
  reason: z.string().trim().max(1000).optional(),
});

/** Form ghi can thiệp (docs/rules/11) — nội dung nhập tự do, hiển thị không dùng HTML thô. */
export const interventionSchema = z
  .object({
    alertId: z.uuid(),
    type: z.enum(InterventionType),
    content: z.string().trim().min(5, 'Mô tả can thiệp ít nhất 5 ký tự.').max(4000),
    outcome: z.string().trim().max(2000).optional().or(z.literal('')),
    status: z.enum(INTERVENTION_STATUSES),
    nextFollowUpAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày hẹn theo dõi dạng YYYY-MM-DD.')
      .optional()
      .or(z.literal('')),
    confidentialityLevel: z.enum(ConfidentialityLevel),
  })
  .refine((v) => v.status !== 'FOLLOW_UP' || Boolean(v.nextFollowUpAt), {
    message: 'Cần theo dõi tiếp thì chọn ngày hẹn theo dõi.',
    path: ['nextFollowUpAt'],
  });
export type InterventionForm = z.infer<typeof interventionSchema>;
