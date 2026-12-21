import { In, type EntityManager } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { AdministrativeClass } from '@/db/entities/administrative-class.entity';
import { AlertStateHistory } from '@/db/entities/alert-state-history.entity';
import { Alert } from '@/db/entities/alert.entity';
import { Course } from '@/db/entities/course.entity';
import { Intervention } from '@/db/entities/intervention.entity';
import { Notification } from '@/db/entities/notification.entity';
import { Student } from '@/db/entities/student.entity';
import { Term } from '@/db/entities/term.entity';
import { User } from '@/db/entities/user.entity';
import {
  AlertStatus,
  ConfidentialityLevel,
  InterventionType,
  NotificationChannel,
  NotificationStatus,
  SEVERITY_ORDER,
} from '@/db/enums';
import { APP_NAME } from '@/lib/app-config';
import { writeAuditLog } from '@/lib/audit';
import { formatVnDateTime } from '@/lib/dates';
import { STUDENT_EMAIL_DOMAIN } from '@/lib/email-domains';
import { getEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { applyAlertTransition, lockAlert } from './alert-lifecycle.service';
import { loadCurrentTriggers } from './current-signals';
import type { NotificationEnqueuer } from './notification-queue';
import {
  composeStudentEmail,
  defaultStudentMessage,
  shownInStudentEmail,
  STUDENT_EMAIL_SIGNAL_LIMIT,
  type StudentEmailSignal,
} from './student-email-template';

/**
 * Cố vấn học tập chủ động gửi email cho sinh viên (Phase 12, docs/rules/06): chỉ cảnh báo sinh
 * viên đã thấy được và còn mở (`ACKNOWLEDGED`/`IN_PROGRESS`). Mỗi lần gửi = 1 can thiệp loại EMAIL
 * (giữ lời nhắn) + 1 thông báo EMAIL chờ gửi + Audit Log `ALERT_STUDENT_EMAILED`, cùng transaction.
 * Gọi SAU assertScope(PROCESS) ở Server Action.
 */

export const STUDENT_MESSAGE_EVENT = 'STUDENT_MESSAGE';
const SENDABLE: readonly AlertStatus[] = [AlertStatus.ACKNOWLEDGED, AlertStatus.IN_PROGRESS];
const WAITING: readonly AlertStatus[] = [AlertStatus.OPEN, AlertStatus.REOPENED];

interface EmailContext {
  studentName: string;
  studentEmail: string;
  termName: string;
  advisorName: string;
  ruleCodes: string[];
  signals: StudentEmailSignal[];
}

const rank = (s: string) => SEVERITY_ORDER.indexOf(s as (typeof SEVERITY_ORDER)[number]);

/** Sinh viên, học kỳ, Cố vấn học tập của lớp, dấu hiệu hiện tại (bỏ luật kết hợp — đã có câu gợi ý). */
async function loadEmailContext(em: EntityManager, alert: Alert): Promise<EmailContext> {
  // Tuần tự: `em` có thể là kết nối của 1 transaction (pg không chạy song song trên 1 kết nối).
  const student = await em.findOne(Student, { where: { studentId: alert.studentId } });
  const user = await em.findOne(User, { where: { userId: alert.studentId } });
  const term = await em.findOne(Term, { where: { termId: alert.termId } });
  // Luật thử nghiệm không vào email gửi sinh viên (docs/rules/08) — lời nhắn lẫn danh sách dấu hiệu.
  const triggers = ((await loadCurrentTriggers(em, [alert])).get(alert.alertId) ?? []).filter((t) =>
    shownInStudentEmail(t.ruleCode),
  );
  const cls = student
    ? await em.findOne(AdministrativeClass, { where: { classId: student.classId } })
    : null;
  const advisor = cls?.advisorId
    ? await em.findOne(User, { where: { userId: cls.advisorId } })
    : null;
  const listed = triggers
    .filter((t) => !t.ruleCode.startsWith('COMB'))
    .sort((a, b) => rank(b.severity) - rank(a.severity) || a.ruleCode.localeCompare(b.ruleCode))
    .slice(0, STUDENT_EMAIL_SIGNAL_LIMIT);
  const courseIds = [...new Set(listed.map((t) => t.scopeId))].filter(
    (id) => id !== alert.studentId,
  );
  const courses =
    courseIds.length > 0 ? await em.find(Course, { where: { courseId: In(courseIds) } }) : [];
  const courseName = new Map(courses.map((c) => [c.courseId, c.courseName]));
  return {
    studentName: student?.fullName ?? alert.studentId,
    studentEmail: user?.email ?? '',
    termName: term?.termName ?? alert.termId,
    advisorName: advisor?.fullName ?? 'Cố vấn học tập của lớp',
    ruleCodes: triggers.map((t) => t.ruleCode),
    signals: listed.map((t) => ({
      course:
        t.scopeId === alert.studentId
          ? 'Cả học kỳ'
          : `${courseName.get(t.scopeId) ?? t.scopeId} (${t.scopeId})`,
      reason: t.reason,
    })),
  };
}

/**
 * Lần gửi email gần nhất cho sinh viên của cảnh báo, tính TỪ lần mở lại gần nhất (thư cũ trước khi
 * mở lại không tính); thư lỗi không tính.
 */
export async function lastStudentEmailAt(em: EntityManager, alertId: string): Promise<Date | null> {
  const reopened = await em
    .createQueryBuilder(AlertStateHistory, 'h')
    .select('MAX(h.changedAt)', 'at')
    .where('h.alertId = :alertId', { alertId })
    .andWhere('h.toStatus = :reopened', { reopened: AlertStatus.REOPENED })
    .getRawOne<{ at: Date | null }>();
  const qb = em
    .createQueryBuilder(Notification, 'n')
    .select('MAX(n.createdAt)', 'at')
    .where('n.alertId = :alertId', { alertId })
    .andWhere('n.event = :event', { event: STUDENT_MESSAGE_EVENT })
    .andWhere('n.status <> :failed', { failed: NotificationStatus.FAILED });
  if (reopened?.at) qb.andWhere('n.createdAt > :since', { since: reopened.at });
  const row = await qb.getRawOne<{ at: Date | null }>();
  return row?.at ? new Date(row.at) : null;
}

/** Ghi can thiệp + thông báo chờ gửi cho cảnh báo ĐÃ KHÓA; trả id thông báo. */
async function emailStudentLocked(
  em: EntityManager,
  alert: Alert,
  actorId: string,
  message: string,
): Promise<string> {
  if (!SENDABLE.includes(alert.status)) {
    throw new AppError(
      'ALERT_NOT_SENDABLE',
      'Chỉ gửi email cho sinh viên khi cảnh báo đã xác nhận và chưa đóng.',
    );
  }
  const student = await em.findOne(User, { where: { userId: alert.studentId } });
  if (!student?.email.endsWith(STUDENT_EMAIL_DOMAIN)) {
    throw new AppError('STUDENT_EMAIL_MISSING', 'Sinh viên chưa có email trường hợp lệ.');
  }
  const intervention = em.create(Intervention, {
    alertId: alert.alertId,
    performedBy: actorId,
    type: InterventionType.EMAIL,
    content: message,
    performedAt: new Date(),
    outcome: null,
    nextFollowUpAt: null,
    status: 'DONE',
    confidentialityLevel: ConfidentialityLevel.NORMAL,
  });
  await em.insert(Intervention, intervention);
  const notification = em.create(Notification, {
    alertId: alert.alertId,
    recipientId: student.userId,
    channel: NotificationChannel.EMAIL,
    status: NotificationStatus.QUEUED,
    event: STUDENT_MESSAGE_EVENT,
    evaluationRunId: null,
    interventionId: intervention.interventionId,
  });
  await em.insert(Notification, notification);
  // Audit Log không chứa lời nhắn (docs/rules/06).
  await writeAuditLog(
    {
      actorId,
      action: 'ALERT_STUDENT_EMAILED',
      targetType: 'Alert',
      targetId: alert.alertId,
      detail: {
        studentId: alert.studentId,
        notificationId: notification.notificationId,
        interventionId: intervention.interventionId,
      },
    },
    em,
  );
  if (alert.status === AlertStatus.ACKNOWLEDGED) {
    alert.status = await applyAlertTransition(
      em,
      alert,
      AlertStatus.IN_PROGRESS,
      actorId,
      'Đã gửi email cho sinh viên.',
    );
  }
  return notification.notificationId;
}

/**
 * Xác nhận cảnh báo (OPEN/REOPENED → ACKNOWLEDGED), kèm gửi email nếu `message` khác NULL — cùng
 * transaction: gửi lỗi thì không xác nhận.
 */
export async function acknowledgeAlert(
  alertId: string,
  actorId: string,
  message: string | null,
  notify: NotificationEnqueuer,
): Promise<{ emailed: boolean }> {
  const ds = await getDataSource();
  const notificationId = await ds.transaction(async (em) => {
    const alert = await lockAlert(em, alertId);
    if (!WAITING.includes(alert.status)) {
      throw new AppError('INVALID_TRANSITION', 'Cảnh báo này đã được xác nhận trước đó.');
    }
    alert.status = await applyAlertTransition(em, alert, AlertStatus.ACKNOWLEDGED, actorId, null);
    return message === null ? null : emailStudentLocked(em, alert, actorId, message);
  });
  if (notificationId) await notify([notificationId]);
  return { emailed: notificationId !== null };
}

/** Gửi email cho cảnh báo đã xác nhận. Đã gửi (từ lần mở lại gần nhất) mà chưa `force` → hỏi lại. */
export async function sendStudentEmail(
  alertId: string,
  actorId: string,
  message: string,
  force: boolean,
  notify: NotificationEnqueuer,
): Promise<void> {
  const ds = await getDataSource();
  const notificationId = await ds.transaction(async (em) => {
    const alert = await lockAlert(em, alertId);
    const last = await lastStudentEmailAt(em, alertId);
    if (last && !force) {
      throw new AppError(
        'ALREADY_EMAILED',
        `Đã gửi email cho sinh viên lúc ${formatVnDateTime(last)}. Bấm gửi lại nếu vẫn muốn gửi.`,
      );
    }
    return emailStudentLocked(em, alert, actorId, message);
  });
  await notify([notificationId]);
}

export interface BulkEmailPlan {
  /** Cảnh báo sẽ xác nhận (nếu đang chờ) và gửi thư. */
  send: string[];
  /** Đã gửi email từ lần mở lại gần nhất. */
  skippedSent: number;
  /** Không thuộc lớp mình, đã đóng, hoặc không tồn tại. */
  skippedOther: number;
}

/** Phân loại các cảnh báo được chọn để gửi hàng loạt — chỉ cảnh báo lớp do `advisorId` phụ trách. */
export async function planBulkStudentEmail(
  advisorId: string,
  alertIds: readonly string[],
): Promise<BulkEmailPlan> {
  const ds = await getDataSource();
  const ids = [...new Set(alertIds)];
  const alerts = ids.length
    ? await ds
        .getRepository(Alert)
        .createQueryBuilder('a')
        .innerJoin(Student, 's', 's.studentId = a.studentId')
        .innerJoin(AdministrativeClass, 'c', 'c.classId = s.classId')
        .where('a.alertId IN (:...ids)', { ids })
        .andWhere('c.advisorId = :advisorId', { advisorId })
        .andWhere('a.status IN (:...statuses)', { statuses: [...WAITING, ...SENDABLE] })
        .getMany()
    : [];
  const send: string[] = [];
  let skippedSent = 0;
  for (const a of alerts) {
    if (SENDABLE.includes(a.status) && (await lastStudentEmailAt(ds.manager, a.alertId))) {
      skippedSent += 1;
    } else {
      send.push(a.alertId);
    }
  }
  return { send, skippedSent, skippedOther: ids.length - alerts.length };
}

/**
 * Gửi hàng loạt (Phase 12): mỗi cảnh báo 1 transaction riêng — xác nhận nếu đang chờ, rồi gửi thư
 * với lời nhắn tự điền theo dấu hiệu của chính sinh viên đó. Lỗi ở 1 cảnh báo → đếm bỏ qua.
 */
export async function bulkAcknowledgeAndEmail(
  advisorId: string,
  alertIds: readonly string[],
  notify: NotificationEnqueuer,
): Promise<{ sent: number; skippedSent: number; skippedOther: number }> {
  const plan = await planBulkStudentEmail(advisorId, alertIds);
  const ds = await getDataSource();
  const notificationIds: string[] = [];
  let failed = 0;
  for (const alertId of plan.send) {
    try {
      notificationIds.push(
        await ds.transaction(async (em) => {
          const alert = await lockAlert(em, alertId);
          if (WAITING.includes(alert.status)) {
            alert.status = await applyAlertTransition(
              em,
              alert,
              AlertStatus.ACKNOWLEDGED,
              advisorId,
              null,
            );
          } else if (await lastStudentEmailAt(em, alertId)) {
            throw new AppError('ALREADY_EMAILED', 'Đã gửi.');
          }
          const ctx = await loadEmailContext(em, alert);
          return emailStudentLocked(
            em,
            alert,
            advisorId,
            defaultStudentMessage(ctx.termName, ctx.ruleCodes),
          );
        }),
      );
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      failed += 1;
    }
  }
  await notify(notificationIds);
  return {
    sent: notificationIds.length,
    skippedSent: plan.skippedSent,
    skippedOther: plan.skippedOther + failed,
  };
}

export interface StudentEmailInfoDto {
  /** Lời nhắn tự điền theo dấu hiệu hiện tại. */
  defaultMessage: string;
  signals: StudentEmailSignal[];
  studentEmail: string;
  advisorName: string;
  termName: string;
  /** Lần gửi gần nhất (từ lần mở lại gần nhất), ISO. */
  lastSentAt: string | null;
}

/** Dữ liệu cho ô gửi email trong Sheet cảnh báo (Cố vấn học tập phụ trách) — gọi SAU assertScope. */
export async function getStudentEmailInfo(alertId: string): Promise<StudentEmailInfoDto | null> {
  const ds = await getDataSource();
  const alert = await ds.getRepository(Alert).findOneBy({ alertId });
  if (!alert) return null;
  const [ctx, last] = await Promise.all([
    loadEmailContext(ds.manager, alert),
    lastStudentEmailAt(ds.manager, alertId),
  ]);
  return {
    defaultMessage: defaultStudentMessage(ctx.termName, ctx.ruleCodes),
    signals: ctx.signals,
    studentEmail: ctx.studentEmail,
    advisorName: ctx.advisorName,
    termName: ctx.termName,
    lastSentAt: last?.toISOString() ?? null,
  };
}

/** Nội dung thư gửi sinh viên cho job `send-notifications` — lời nhắn lấy từ can thiệp đã ghi. */
export async function buildStudentEmail(
  n: Notification,
): Promise<{ to: string; subject: string; text: string }> {
  const ds = await getDataSource();
  const [alert, recipient, intervention] = await Promise.all([
    ds.getRepository(Alert).findOneByOrFail({ alertId: n.alertId }),
    ds.getRepository(User).findOneByOrFail({ userId: n.recipientId }),
    ds.getRepository(Intervention).findOneByOrFail({ interventionId: n.interventionId ?? '' }),
  ]);
  const ctx = await loadEmailContext(ds.manager, alert);
  const performer = await ds.getRepository(User).findOneBy({ userId: intervention.performedBy });
  const mail = composeStudentEmail({
    studentName: ctx.studentName,
    studentId: alert.studentId,
    termName: ctx.termName,
    advisorName: performer?.fullName ?? ctx.advisorName,
    message: intervention.content,
    signals: ctx.signals,
    link: `${getEnv().BETTER_AUTH_URL}/student`,
    appName: APP_NAME,
  });
  return { to: recipient.email, ...mail };
}
