import { describe, expect, it } from 'vitest';
import {
  composeStudentEmail,
  defaultStudentMessage,
  RULE_ADVICE,
  STUDENT_EMAIL_SIGNAL_LIMIT,
} from '@/modules/alerts/services/student-email-template';
import {
  acknowledgeAlertSchema,
  bulkStudentEmailSchema,
  studentEmailSchema,
} from '@/modules/alerts/validators/alert';

const ALERT_ID = '00000000-0000-4000-8000-000000000001';

describe('Phase 12: lời nhắn tự điền theo dấu hiệu', () => {
  it('đủ 12 luật, mỗi luật 1 câu', () => {
    expect(Object.keys(RULE_ADVICE).sort()).toEqual(
      [
        'ACA-01',
        'ACA-02',
        'ACA-03',
        'ACA-04',
        'ATT-01',
        'ATT-02',
        'COMB-01',
        'COMB-02',
        'LMS-01',
        'LMS-02',
        'LMS-03',
        'LMS-04',
      ].sort(),
    );
  });

  it('ghép câu theo thứ tự cố định, mỗi luật 1 lần dù nhiều học phần cùng dấu hiệu', () => {
    const text = defaultStudentMessage('Học kỳ 1', ['LMS-03', 'ATT-01', 'ATT-01', 'COMB-01']);
    const lines = text.split('\n').filter((l) => l.startsWith('- '));
    expect(lines).toEqual([
      `- ${RULE_ADVICE['ATT-01']}`,
      `- ${RULE_ADVICE['LMS-03']}`,
      `- ${RULE_ADVICE['COMB-01']}`,
    ]);
    expect(text).toContain('Học kỳ 1');
    expect(text).toMatch(/Chúc em học tốt!$/);
  });

  it('không còn dấu hiệu → câu mở chung, không gạch đầu dòng; mã luật lạ bị bỏ qua', () => {
    const text = defaultStudentMessage('Học kỳ 1', ['XYZ-99']);
    expect(text).not.toContain('- ');
    expect(text).toContain('cùng em theo dõi');
  });

  it('thư: tối đa 5 dấu hiệu, có đường dẫn, câu tham khảo, không nhận trả lời', () => {
    const mail = composeStudentEmail({
      studentName: 'Nguyễn Văn A',
      studentId: 'KTPM2411001',
      termName: 'Học kỳ 1',
      advisorName: 'Trần Thị B',
      message: '  Lời nhắn.  ',
      signals: Array.from({ length: 7 }, (_, i) => ({ course: `Môn ${i}`, reason: `Lý do ${i}.` })),
      link: 'http://localhost:3000/student',
      appName: 'EWARS',
    });
    expect(mail.subject).toBe('[EWARS] Cố vấn học tập nhắn em về tình hình học tập Học kỳ 1');
    expect(mail.text.match(/^- Môn/gm)).toHaveLength(STUDENT_EMAIL_SIGNAL_LIMIT);
    expect(mail.text).toContain('Chào em Nguyễn Văn A (KTPM2411001),\n\nLời nhắn.\n');
    expect(mail.text).toContain('http://localhost:3000/student');
    expect(mail.text).toContain('Cố vấn học tập: Trần Thị B');
    expect(mail.text).toContain('không phải quyết định học vụ chính thức');
    expect(mail.text).toContain('vui lòng không trả lời');
  });
});

describe('Phase 12: kiểm tra đầu vào', () => {
  it('lời nhắn rỗng hoặc quá 2.000 ký tự bị từ chối', () => {
    expect(studentEmailSchema.safeParse({ alertId: ALERT_ID, message: '   ' }).success).toBe(false);
    expect(
      studentEmailSchema.safeParse({ alertId: ALERT_ID, message: 'a'.repeat(2001) }).success,
    ).toBe(false);
    expect(studentEmailSchema.parse({ alertId: ALERT_ID, message: 'Lời nhắn hợp lệ.' }).force).toBe(
      false,
    );
  });

  it('xác nhận không gửi email: message = null', () => {
    expect(acknowledgeAlertSchema.safeParse({ alertId: ALERT_ID, message: null }).success).toBe(
      true,
    );
  });

  it('gửi hàng loạt: 1–50 cảnh báo', () => {
    expect(bulkStudentEmailSchema.safeParse({ alertIds: [] }).success).toBe(false);
    expect(bulkStudentEmailSchema.safeParse({ alertIds: Array(51).fill(ALERT_ID) }).success).toBe(
      false,
    );
    expect(bulkStudentEmailSchema.safeParse({ alertIds: [ALERT_ID] }).success).toBe(true);
  });
});
