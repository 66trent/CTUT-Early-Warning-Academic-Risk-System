import { describe, expect, it } from 'vitest';
import { RULES } from '@/modules/rule-engine/evaluator/rules';
import { RULES_V3 } from '@/modules/rule-engine/evaluator/v3/rules';
import {
  composeStudentEmail,
  defaultStudentMessage,
  EXPERIMENTAL_RULE_CODES,
  RULE_ADVICE,
  shownInStudentEmail,
  STUDENT_EMAIL_SIGNAL_LIMIT,
} from '@/modules/alerts/services/student-email-template';
import {
  acknowledgeAlertSchema,
  bulkStudentEmailSchema,
  studentEmailSchema,
} from '@/modules/alerts/validators/alert';

const ALERT_ID = '00000000-0000-4000-8000-000000000001';

describe('Phase 12: lời nhắn tự điền theo dấu hiệu', () => {
  it('mỗi luật của cả 2 bộ có đúng 1 câu gợi ý, trừ luật thử nghiệm', () => {
    const codes = new Set(
      [...RULES, ...RULES_V3].map((r) => r.meta.ruleCode).filter(shownInStudentEmail),
    );
    expect(Object.keys(RULE_ADVICE).sort()).toEqual([...codes].sort());
  });

  it('luật thử nghiệm (meta.experimental) không vào email: không câu gợi ý', () => {
    const experimental = RULES_V3.filter((r) => r.meta.experimental).map((r) => r.meta.ruleCode);
    expect([...EXPERIMENTAL_RULE_CODES].sort()).toEqual(experimental.sort());
    expect(experimental.sort()).toEqual(['ATT-03', 'ENG-03', 'LMS-07', 'LMS-08']);
    const text = defaultStudentMessage('Học kỳ 1', ['LMS-08', 'ENG-03']);
    expect(text).not.toContain('- ');
    expect(text).toContain('cùng em theo dõi');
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
