/**
 * Mẫu email Cố vấn học tập gửi sinh viên (Phase 12, docs/rules/06) — hàm thuần, dùng được ở client
 * (xem trước thư) và worker (gửi thật). KHÔNG import DB (bẫy #28). Lời văn trung tính, hướng giải
 * pháp (docs/rules/07); không có Điểm ưu tiên, mức cảnh báo, số liệu thô.
 */

export const STUDENT_MESSAGE_MIN = 10;
export const STUDENT_MESSAGE_MAX = 2000;
/** Số dấu hiệu tối đa liệt kê trong thư. */
export const STUDENT_EMAIL_SIGNAL_LIMIT = 5;
/** Số thư tối đa mỗi lần gửi hàng loạt. */
export const STUDENT_EMAIL_BULK_LIMIT = 50;

/**
 * Luật thử nghiệm của bộ luật 3 (docs/rules/08, người dùng duyệt 2026-12-21): KHÔNG vào email gửi
 * sinh viên — không câu gợi ý, không nằm trong "điểm cần chú ý". Luật chưa kiểm định; câu như "làm
 * trắc nghiệm nhanh bất thường" dễ bị hiểu là nghi gian lận. Cố vấn học tập vẫn thấy trong ứng dụng.
 * Khớp `meta.experimental` của luật (test kiểm).
 */
export const EXPERIMENTAL_RULE_CODES: ReadonlySet<string> = new Set([
  'ATT-03',
  'LMS-07',
  'LMS-08',
  'ENG-03',
]);

/** Dấu hiệu được nhắc tới trong email gửi sinh viên (bỏ luật thử nghiệm). */
export const shownInStudentEmail = (ruleCode: string) => !EXPERIMENTAL_RULE_CODES.has(ruleCode);

/** 1 câu gợi ý cho mỗi luật (trừ luật thử nghiệm) — thứ tự khóa = thứ tự câu trong lời nhắn. */
export const RULE_ADVICE: Readonly<Record<string, string>> = {
  'ATT-01':
    'Em sắp xếp tham gia đầy đủ các buổi học còn lại để không vượt số buổi vắng cho phép; nếu có lý do vắng, em báo sớm với giảng viên học phần.',
  'ATT-02':
    'Thời gian gần đây số tiết vắng của em tăng nhanh; em xem lại lịch học và đi học đều đặn trở lại.',
  'ATT-04':
    'Em đã vắng mấy buổi liền gần đây; em đi học lại ngay buổi tới và hỏi bạn hoặc giảng viên phần đã bỏ lỡ.',
  'ATT-05':
    'Nếu giữ nhịp vắng như hiện nay, em có thể vượt số buổi vắng cho phép trước khi học phần kết thúc; em ưu tiên đi học đầy đủ từ buổi tới.',
  'LMS-01': 'Em hoàn thành các bài trắc nghiệm còn thiếu trên hệ thống học trực tuyến.',
  'LMS-02':
    'Em xem lại các bài gần đây và ôn thêm phần kiến thức chưa vững; cần thì hỏi giảng viên học phần.',
  'LMS-03':
    'Em hoàn thành các bài thực hành còn thiếu và hỏi giảng viên học phần xem còn được nộp bổ sung không.',
  'LMS-04': 'Em theo dõi hạn nộp để nộp bài đúng hạn.',
  'LMS-05':
    'Em hoàn thành các bài còn thiếu trên hệ thống học trực tuyến và hỏi giảng viên học phần xem còn được nộp bổ sung không.',
  'LMS-06': 'Em đã bỏ mấy bài liền gần đây; em làm lại từ bài mới nhất để theo kịp lớp.',
  'ENG-01':
    'Đã mấy buổi học em chưa vào học trên hệ thống học trực tuyến; em vào xem tài liệu và bài của các buổi gần đây.',
  'ENG-02': 'Gần đây em vào học trực tuyến ít hơn trước; em giữ thói quen học đều mỗi tuần.',
  'ACA-01': 'Em có học phần chưa đạt; em tìm hiểu kế hoạch học lại và đăng ký vào học kỳ phù hợp.',
  'ACA-02':
    'Số tín chỉ chưa đạt trong học kỳ của em khá nhiều; em cân nhắc khối lượng đăng ký học kỳ tới cho vừa sức.',
  'ACA-03':
    'Điểm trung bình học kỳ của em đang thấp; em lập kế hoạch ôn tập và ưu tiên các học phần quan trọng.',
  'ACA-04':
    'Kết quả học tập của em giảm so với học kỳ trước; em dành thời gian xem lại cách học và tìm nguyên nhân.',
  'COMB-01':
    'Nhiều mặt học tập của em cùng cần chú ý; em hẹn gặp Thầy/Cô để cùng lập kế hoạch cho học kỳ này.',
  'COMB-02':
    'Em đang học lại học phần; em cố gắng theo kịp ngay từ đầu và hỏi giảng viên khi chưa hiểu bài.',
};

const CLOSING =
  'Nếu đang gặp khó khăn trong học tập hay cuộc sống, em chủ động trao đổi với Thầy/Cô hoặc giảng viên học phần để được hỗ trợ kịp thời. Chúc em học tốt!';

/**
 * Lời nhắn tự điền: câu mở + 1 câu gợi ý / luật đang có dấu hiệu (mỗi luật 1 lần, theo thứ tự
 * `RULE_ADVICE`) + câu kết. Không có dấu hiệu nào (đã hết) → chỉ câu mở chung + câu kết.
 */
export function defaultStudentMessage(termName: string, ruleCodes: readonly string[]): string {
  const present = new Set(ruleCodes);
  const advice = Object.entries(RULE_ADVICE)
    .filter(([code]) => present.has(code))
    .map(([, text]) => `- ${text}`);
  const opening =
    advice.length > 0
      ? `Thầy/Cô là Cố vấn học tập của lớp em. Qua theo dõi ${termName}, Thầy/Cô thấy em có một số điểm cần chú ý (chi tiết ở cuối thư). Thầy/Cô gợi ý em:`
      : `Thầy/Cô là Cố vấn học tập của lớp em. Thầy/Cô gửi thư này để cùng em theo dõi tình hình học tập ${termName}.`;
  return [opening, ...advice, '', CLOSING].join('\n');
}

export interface StudentEmailSignal {
  /** Tên học phần (mã) hoặc "Cả học kỳ". */
  course: string;
  reason: string;
}

export interface StudentEmailInput {
  studentName: string;
  studentId: string;
  termName: string;
  advisorName: string;
  message: string;
  signals: readonly StudentEmailSignal[];
  /** Đường dẫn trang sinh viên (`<gốc>/student`). */
  link: string;
  appName: string;
}

/** Tiêu đề + nội dung văn bản thuần của thư (docs/rules/06) — không HTML, không Reply-To. */
export function composeStudentEmail(input: StudentEmailInput): { subject: string; text: string } {
  const signals = input.signals.slice(0, STUDENT_EMAIL_SIGNAL_LIMIT);
  const lines = [
    `Chào em ${input.studentName} (${input.studentId}),`,
    '',
    input.message.trim(),
    '',
  ];
  if (signals.length > 0) {
    lines.push('Các điểm cần chú ý:', ...signals.map((s) => `- ${s.course}: ${s.reason}`), '');
  }
  lines.push(
    `Xem chi tiết tình hình học tập của em: ${input.link}`,
    '',
    `Cố vấn học tập: ${input.advisorName}`,
    '',
    '---',
    'Thông tin trên mang tính tham khảo, không phải quyết định học vụ chính thức.',
    'Thư gửi tự động từ hệ thống, vui lòng không trả lời thư này.',
  );
  return {
    subject: `[${input.appName}] Cố vấn học tập nhắn em về tình hình học tập ${input.termName}`,
    text: lines.join('\n'),
  };
}
