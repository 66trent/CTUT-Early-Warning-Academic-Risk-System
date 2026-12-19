'use server';

import { z } from 'zod';
import { UserRole } from '@/db/enums';
import { runAction } from '@/lib/action';
import { writeAuditLog } from '@/lib/audit';
import { assertScope, type SessionUser } from '@/lib/authz';
import { vnStartOfDay } from '@/lib/dates';
import { type ActionResult, ForbiddenError } from '@/lib/errors';
import {
  acknowledgeLowAlerts,
  changeAlertStatus,
  recordIntervention,
} from '../services/alert-lifecycle.service';
import {
  type AlertDetailDto,
  alertOwner,
  getAlertDetail,
  getTriggerEvidence,
} from '../services/alert-query.service';
import {
  type InAppNotificationDto,
  listInAppNotifications,
  markInAppNotificationRead,
  markInAppNotificationsRead,
} from '../services/notification.service';
import {
  listUpdateNotifications,
  markUpdateNotificationsRead,
  type UpdateNotificationDto,
} from '../services/update-notification.service';
import { enqueueNotificationEmails } from '../services/notification-queue';
import {
  acknowledgeAlert,
  bulkAcknowledgeAndEmail,
  planBulkStudentEmail,
  sendStudentEmail,
} from '../services/student-email.service';
import {
  acknowledgeAlertSchema,
  alertIdSchema,
  bulkStudentEmailSchema,
  changeAlertStatusSchema,
  studentEmailSchema,
  interventionSchema,
  termIdSchema,
  triggerIdSchema,
} from '../validators/alert';

const VIEWERS = [UserRole.ADVISOR, UserRole.ADMIN] as const;
const ADVISOR = [UserRole.ADVISOR] as const;
const notificationIdSchema = z.object({ notificationId: z.uuid() });

const REVALIDATE = ['/advisor', '/admin/alerts', '/student'];

/** Phạm vi qua lớp sinh hoạt (docs/rules/06) — "không có quyền" và "không tồn tại" cùng 1 lỗi. */
async function scopeAlert(user: SessionUser, alertId: string, action: 'READ' | 'PROCESS') {
  const studentId = await alertOwner(alertId);
  if (!studentId) throw new ForbiddenError();
  await assertScope(user, { studentId, resourceType: 'Alert', action });
  return studentId;
}

/** Chi tiết cảnh báo cho Sheet. Admin xem (chỉ đọc) → Audit Log xem hồ sơ (docs/rules/06). */
export async function getAlertDetailAction(raw: unknown): Promise<ActionResult<AlertDetailDto>> {
  return runAction(raw, {
    roles: VIEWERS,
    schema: alertIdSchema,
    run: async ({ alertId }, user) => {
      const studentId = await scopeAlert(user, alertId, 'READ');
      const canProcess = user.role === UserRole.ADVISOR;
      if (!canProcess) {
        await writeAuditLog({
          actorId: user.userId,
          action: 'STUDENT_PROFILE_VIEWED',
          targetType: 'Alert',
          targetId: alertId,
          detail: { studentId },
        });
      }
      const detail = await getAlertDetail(alertId, { canProcess });
      if (!detail) throw new ForbiddenError();
      return detail;
    },
  });
}

/** Bằng chứng chi tiết 1 dấu hiệu — chỉ tải khi mở Accordion (docs/rules/05). */
export async function getTriggerEvidenceAction(
  raw: unknown,
): Promise<ActionResult<{ label: string; value: string }[]>> {
  return runAction(raw, {
    roles: VIEWERS,
    schema: triggerIdSchema,
    run: async ({ triggerId }, user) => {
      const evidence = await getTriggerEvidence(triggerId);
      if (!evidence) throw new ForbiddenError();
      await assertScope(user, { studentId: evidence.studentId, resourceType: 'Alert' });
      return evidence.rows;
    },
  });
}

/** Đổi trạng thái — chỉ Cố vấn học tập phụ trách (Admin bị chặn ở assertScope PROCESS). */
export async function changeAlertStatusAction(raw: unknown): Promise<ActionResult<null>> {
  return runAction(raw, {
    roles: ADVISOR,
    schema: changeAlertStatusSchema,
    revalidate: REVALIDATE,
    run: async (input, user) => {
      await scopeAlert(user, input.alertId, 'PROCESS');
      await changeAlertStatus(input.alertId, input.toStatus, user.userId, input.reason ?? null);
      return null;
    },
  });
}

/** Ghi can thiệp trong Sheet — chỉ Cố vấn học tập phụ trách. */
export async function recordInterventionAction(raw: unknown): Promise<ActionResult<null>> {
  return runAction(raw, {
    roles: ADVISOR,
    schema: interventionSchema,
    revalidate: REVALIDATE,
    run: async (input, user) => {
      await scopeAlert(user, input.alertId, 'PROCESS');
      await recordIntervention(
        input.alertId,
        {
          type: input.type,
          content: input.content,
          outcome: input.outcome || null,
          status: input.status,
          nextFollowUpAt: input.nextFollowUpAt ? vnStartOfDay(input.nextFollowUpAt) : null,
          confidentialityLevel: input.confidentialityLevel,
        },
        user.userId,
      );
      return null;
    },
  });
}

/**
 * Xác nhận cảnh báo, kèm gửi email cho sinh viên khi có lời nhắn (Phase 12, docs/rules/06) — chỉ
 * Cố vấn học tập phụ trách.
 */
export async function acknowledgeAlertAction(
  raw: unknown,
): Promise<ActionResult<{ emailed: boolean }>> {
  return runAction(raw, {
    roles: ADVISOR,
    schema: acknowledgeAlertSchema,
    revalidate: REVALIDATE,
    run: async ({ alertId, message }, user) => {
      await scopeAlert(user, alertId, 'PROCESS');
      return acknowledgeAlert(alertId, user.userId, message, enqueueNotificationEmails);
    },
  });
}

/** Gửi email cho sinh viên của 1 cảnh báo đã xác nhận — chỉ Cố vấn học tập phụ trách. */
export async function sendStudentEmailAction(raw: unknown): Promise<ActionResult<null>> {
  return runAction(raw, {
    roles: ADVISOR,
    schema: studentEmailSchema,
    revalidate: REVALIDATE,
    run: async ({ alertId, message, force }, user) => {
      await scopeAlert(user, alertId, 'PROCESS');
      await sendStudentEmail(alertId, user.userId, message, force, enqueueNotificationEmails);
      return null;
    },
  });
}

/** Tóm tắt trước khi gửi hàng loạt: số thư sẽ gửi / bỏ qua. Phạm vi: lớp của chính mình. */
export async function planBulkStudentEmailAction(
  raw: unknown,
): Promise<ActionResult<{ send: number; skippedSent: number; skippedOther: number }>> {
  return runAction(raw, {
    roles: ADVISOR,
    schema: bulkStudentEmailSchema,
    run: async ({ alertIds }, user) => {
      const plan = await planBulkStudentEmail(user.userId, alertIds);
      return { ...plan, send: plan.send.length };
    },
  });
}

/** Xác nhận và gửi email hàng loạt (≤ 50) — lời nhắn tự điền; phạm vi: lớp của chính mình. */
export async function bulkStudentEmailAction(
  raw: unknown,
): Promise<ActionResult<{ sent: number; skippedSent: number; skippedOther: number }>> {
  return runAction(raw, {
    roles: ADVISOR,
    schema: bulkStudentEmailSchema,
    revalidate: REVALIDATE,
    run: ({ alertIds }, user) =>
      bulkAcknowledgeAndEmail(user.userId, alertIds, enqueueNotificationEmails),
  });
}

/** "Đánh dấu đã xem" mọi cảnh báo mức Thấp đang chờ (phạm vi: lớp của chính mình). */
export async function acknowledgeLowAlertsAction(raw: unknown): Promise<ActionResult<number>> {
  return runAction(raw, {
    roles: ADVISOR,
    schema: termIdSchema,
    revalidate: REVALIDATE,
    run: ({ termId }, user) => acknowledgeLowAlerts(user.userId, termId),
  });
}

export async function listMyNotificationsAction(): Promise<
  ActionResult<{ items: InAppNotificationDto[]; unread: number }>
> {
  return runAction(
    {},
    {
      roles: ADVISOR,
      schema: termIdSchema.partial(),
      run: (_, user) => listInAppNotifications(user.userId),
    },
  );
}

export async function markNotificationReadAction(raw: unknown): Promise<ActionResult<null>> {
  return runAction(raw, {
    roles: ADVISOR,
    schema: notificationIdSchema,
    run: async ({ notificationId }, user) => {
      await markInAppNotificationRead(user.userId, notificationId);
      return null;
    },
  });
}

export async function markNotificationsReadAction(): Promise<ActionResult<null>> {
  return runAction(
    {},
    {
      roles: ADVISOR,
      schema: termIdSchema.partial(),
      run: async (_, user) => {
        await markInAppNotificationsRead(user.userId);
        return null;
      },
    },
  );
}

export interface BellDto {
  /** Thông báo cảnh báo (chỉ Cố vấn học tập). */
  alerts: InAppNotificationDto[];
  /** "Dữ liệu vừa cập nhật / đánh giá đã cập nhật" (Admin + Cố vấn học tập). */
  updates: UpdateNotificationDto[];
  unread: number;
}

/** Chuông (Phase 10c): Admin + Cố vấn học tập — chỉ thông báo của chính người gọi. */
export async function listMyBellAction(): Promise<ActionResult<BellDto>> {
  return runAction(
    {},
    {
      roles: VIEWERS,
      schema: termIdSchema.partial(),
      run: async (_, user) => {
        const [alerts, updates] = await Promise.all([
          user.role === UserRole.ADVISOR
            ? listInAppNotifications(user.userId)
            : Promise.resolve({ items: [], unread: 0 }),
          listUpdateNotifications(user.userId),
        ]);
        return {
          alerts: alerts.items,
          updates: updates.items,
          unread: alerts.unread + updates.unread,
        };
      },
    },
  );
}

const updateIdSchema = z.object({ id: z.uuid().optional() });

/** Đánh dấu đã đọc thông báo cập nhật (`id` trống = tất cả) — của chính người gọi. */
export async function markUpdatesReadAction(raw: unknown): Promise<ActionResult<null>> {
  return runAction(raw, {
    roles: VIEWERS,
    schema: updateIdSchema,
    run: async ({ id }, user) => {
      await markUpdateNotificationsRead(user.userId, id);
      if (!id && user.role === UserRole.ADVISOR) await markInAppNotificationsRead(user.userId);
      return null;
    },
  });
}
