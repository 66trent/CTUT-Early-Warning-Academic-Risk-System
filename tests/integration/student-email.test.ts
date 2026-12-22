import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type DataSource } from 'typeorm';
import { closeDataSource, getDataSource } from '@/db/data-source';
import { AlertStateHistory } from '@/db/entities/alert-state-history.entity';
import { Alert } from '@/db/entities/alert.entity';
import { AuditLog } from '@/db/entities/audit-log.entity';
import { Intervention } from '@/db/entities/intervention.entity';
import { Notification } from '@/db/entities/notification.entity';
import { AlertStatus, InterventionType, NotificationChannel, NotificationStatus } from '@/db/enums';
import { getAlertDetail } from '@/modules/alerts/services/alert-query.service';
import {
  acknowledgeAlert,
  buildStudentEmail,
  bulkAcknowledgeAndEmail,
  lastStudentEmailAt,
  planBulkStudentEmail,
  sendStudentEmail,
} from '@/modules/alerts/services/student-email.service';
import { defaultStudentMessage } from '@/modules/alerts/services/student-email-template';
import { cleanupDemo, DEMO, endOf, evaluate, setupDemo } from '../helpers/demo-setup';
import { useMemoryStorage } from '../helpers/import-helpers';

/** Phase 12 — Cố vấn học tập gửi email cho sinh viên (docs/rules/06), trên học kỳ thử. */
let ds: DataSource;
const queued: string[] = [];
const notify = (ids: readonly string[]) => {
  queued.push(...ids);
  return Promise.resolve();
};
const MESSAGE = 'Thầy/Cô nhắc em đi học đầy đủ các buổi còn lại.';

async function alertOf(studentId: string): Promise<Alert> {
  return ds.getRepository(Alert).findOneByOrFail({ studentId, termId: DEMO.hk1 });
}

async function emailsOf(alertId: string): Promise<Notification[]> {
  return ds.getRepository(Notification).find({
    where: { alertId, event: 'STUDENT_MESSAGE' },
    order: { createdAt: 'ASC' },
  });
}

beforeAll(async () => {
  ds = await getDataSource();
  useMemoryStorage();
  await setupDemo(ds);
  await evaluate(DEMO.hk1, endOf('2025-10-10'));
});

afterAll(async () => {
  await cleanupDemo(ds);
  await closeDataSource();
});

describe('Phase 12: ô gửi email trong chi tiết cảnh báo', () => {
  it('Cố vấn học tập phụ trách thấy lời nhắn tự điền theo dấu hiệu; Admin không có ô gửi', async () => {
    const alert = await alertOf('TSTK2411910');
    const forAdvisor = await getAlertDetail(alert.alertId, { canProcess: true });
    const forAdmin = await getAlertDetail(alert.alertId, { canProcess: false });
    expect(forAdmin?.studentEmail).toBeNull();
    const info = forAdvisor?.studentEmail;
    expect(info?.defaultMessage).toBe(
      defaultStudentMessage(info?.termName ?? '', ['ATT-01', 'ATT-05', 'COMB-01', 'LMS-05']),
    );
    expect(info?.studentEmail).toMatch(/@student\.ctuet\.edu\.vn$/);
    expect(info?.lastSentAt).toBeNull();
    // Luật kết hợp không liệt kê (đã có câu gợi ý); còn ATT-01, ATT-05, LMS-05.
    expect(info?.signals).toHaveLength(3);
    expect(Object.getPrototypeOf(info)).toBe(Object.prototype);
  });
});

describe('Phase 12: xác nhận kèm email', () => {
  it('xác nhận + gửi: 1 can thiệp EMAIL, 1 thư chờ gửi tới sinh viên, Audit Log, sang Đang xử lý', async () => {
    const alert = await alertOf('TSTK2411903');
    queued.length = 0;
    expect(await acknowledgeAlert(alert.alertId, DEMO.advisorA, MESSAGE, notify)).toEqual({
      emailed: true,
    });
    expect((await alertOf('TSTK2411903')).status).toBe(AlertStatus.IN_PROGRESS);
    const [email, ...rest] = await emailsOf(alert.alertId);
    expect(rest).toEqual([]);
    expect(email).toMatchObject({
      recipientId: 'TSTK2411903',
      channel: NotificationChannel.EMAIL,
      status: NotificationStatus.QUEUED,
      evaluationRunId: null,
    });
    expect(queued).toEqual([email?.notificationId]);
    const intervention = await ds
      .getRepository(Intervention)
      .findOneByOrFail({ interventionId: email?.interventionId ?? '' });
    expect(intervention).toMatchObject({ type: InterventionType.EMAIL, content: MESSAGE });
    const audit = await ds
      .getRepository(AuditLog)
      .findOneByOrFail({ action: 'ALERT_STUDENT_EMAILED', targetId: alert.alertId });
    expect(JSON.stringify(audit.detail)).not.toContain(MESSAGE);
    const history = await ds
      .getRepository(AlertStateHistory)
      .find({ where: { alertId: alert.alertId }, order: { changedAt: 'ASC' } });
    expect(history.map((h) => h.toStatus)).toEqual([
      AlertStatus.OPEN,
      AlertStatus.ACKNOWLEDGED,
      AlertStatus.IN_PROGRESS,
    ]);
    const detail = await getAlertDetail(alert.alertId, { canProcess: true });
    expect(detail?.interventions[0]?.emailStatus).toBe(NotificationStatus.QUEUED);
    expect(detail?.studentEmail?.lastSentAt).not.toBeNull();
  });

  it('nội dung thư: lời nhắn + dấu hiệu + đường dẫn; KHÔNG Điểm ưu tiên, mức cảnh báo', async () => {
    const [email] = await emailsOf((await alertOf('TSTK2411903')).alertId);
    if (!email) throw new Error('thiếu thư');
    const mail = await buildStudentEmail(email);
    expect(mail.to).toMatch(/@student\.ctuet\.edu\.vn$/);
    expect(mail.text).toContain(MESSAGE);
    expect(mail.text).toContain('Các điểm cần chú ý:');
    expect(mail.text).toContain('/student');
    expect(mail.text).toContain(`Cố vấn học tập: Cố vấn ${DEMO.advisorA}`);
    for (const banned of ['Điểm ưu tiên', 'Rất cao', 'CRITICAL', 'mức Cao', 'Mức ']) {
      expect(mail.text).not.toContain(banned);
    }
  });

  it('xác nhận KHÔNG gửi (bỏ tick): chỉ Đã xác nhận, không có thư', async () => {
    const alert = await alertOf('TSTK2411904');
    expect(await acknowledgeAlert(alert.alertId, DEMO.advisorA, null, notify)).toEqual({
      emailed: false,
    });
    expect((await alertOf('TSTK2411904')).status).toBe(AlertStatus.ACKNOWLEDGED);
    expect(await emailsOf(alert.alertId)).toEqual([]);
  });

  it('cảnh báo đã xác nhận rồi → không xác nhận lại được', async () => {
    const alert = await alertOf('TSTK2411904');
    await expect(
      acknowledgeAlert(alert.alertId, DEMO.advisorA, MESSAGE, notify),
    ).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
  });
});

describe('Phase 12: gửi email cho cảnh báo đã xác nhận', () => {
  it('cảnh báo chưa xác nhận (sinh viên chưa thấy) → không gửi được', async () => {
    const alert = await alertOf('TSTK2411905');
    await expect(
      sendStudentEmail(alert.alertId, DEMO.advisorA, MESSAGE, false, notify),
    ).rejects.toMatchObject({ code: 'ALERT_NOT_SENDABLE' });
    expect(await emailsOf(alert.alertId)).toEqual([]);
  });

  it('gửi lần 2 phải xác nhận gửi lại; force → thư thứ hai', async () => {
    const alert = await alertOf('TSTK2411904');
    await sendStudentEmail(alert.alertId, DEMO.advisorA, MESSAGE, false, notify);
    await expect(
      sendStudentEmail(alert.alertId, DEMO.advisorA, MESSAGE, false, notify),
    ).rejects.toMatchObject({ code: 'ALREADY_EMAILED' });
    await sendStudentEmail(alert.alertId, DEMO.advisorA, MESSAGE, true, notify);
    expect(await emailsOf(alert.alertId)).toHaveLength(2);
  });

  it('thư gửi trước lần mở lại gần nhất không tính "đã gửi"; thư lỗi không tính', async () => {
    const alert = await alertOf('TSTK2411904');
    expect(await lastStudentEmailAt(ds.manager, alert.alertId)).not.toBeNull();
    await ds.getRepository(AlertStateHistory).insert({
      alertId: alert.alertId,
      fromStatus: AlertStatus.RESOLVED,
      toStatus: AlertStatus.REOPENED,
      changedBy: null,
      reason: 'thử',
      changedAt: new Date(Date.now() + 1000),
    });
    expect(await lastStudentEmailAt(ds.manager, alert.alertId)).toBeNull();
    const failedAlert = await alertOf('TSTK2411903');
    await ds
      .getRepository(Notification)
      .update(
        { alertId: failedAlert.alertId, event: 'STUDENT_MESSAGE' },
        { status: NotificationStatus.FAILED },
      );
    expect(await lastStudentEmailAt(ds.manager, failedAlert.alertId)).toBeNull();
  });
});

describe('Phase 12: gửi hàng loạt', () => {
  it('Cố vấn học tập lớp khác: mọi cảnh báo bị bỏ qua', async () => {
    const ids = [(await alertOf('TSTK2411902')).alertId, (await alertOf('TSTK2411906')).alertId];
    expect(await planBulkStudentEmail(DEMO.advisorB, ids)).toEqual({
      send: [],
      skippedSent: 0,
      skippedOther: 2,
    });
    expect(await bulkAcknowledgeAndEmail(DEMO.advisorB, ids, notify)).toEqual({
      sent: 0,
      skippedSent: 0,
      skippedOther: 2,
    });
    expect((await alertOf('TSTK2411902')).status).toBe(AlertStatus.OPEN);
  });

  it('xác nhận + gửi cảnh báo đang chờ, bỏ qua cảnh báo đã gửi và id lạ; lời nhắn tự điền', async () => {
    const pending = await alertOf('TSTK2411906');
    const emailed = await alertOf('TSTK2411911');
    await acknowledgeAlert(emailed.alertId, DEMO.advisorA, MESSAGE, notify);
    const ids = [pending.alertId, emailed.alertId, '00000000-0000-4000-8000-000000000009'];
    expect(await planBulkStudentEmail(DEMO.advisorA, ids)).toMatchObject({
      send: [pending.alertId],
      skippedSent: 1,
      skippedOther: 1,
    });
    queued.length = 0;
    expect(await bulkAcknowledgeAndEmail(DEMO.advisorA, ids, notify)).toEqual({
      sent: 1,
      skippedSent: 1,
      skippedOther: 1,
    });
    expect((await alertOf('TSTK2411906')).status).toBe(AlertStatus.IN_PROGRESS);
    const [email] = await emailsOf(pending.alertId);
    expect(queued).toEqual([email?.notificationId]);
    const intervention = await ds
      .getRepository(Intervention)
      .findOneByOrFail({ interventionId: email?.interventionId ?? '' });
    const info = await getAlertDetail(pending.alertId, { canProcess: true });
    expect(intervention.content).toBe(defaultStudentMessage(info?.termName ?? '', ['LMS-02']));
  });
});
