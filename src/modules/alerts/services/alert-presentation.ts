/** Lời văn hiển thị cho dấu hiệu cảnh báo — dùng được ở client (không import DB). */
export type SignalSource = 'ATTENDANCE' | 'LMS' | 'ENGAGEMENT' | 'COMBINED';

/** Mọi nguồn dấu hiệu, theo thứ tự hiển thị (docs/rules/08). */
export const SIGNAL_SOURCES: readonly SignalSource[] = [
  'ATTENDANCE',
  'LMS',
  'ENGAGEMENT',
  'COMBINED',
];

/** Ngưỡng "quá hạn chưa xác nhận" (giờ thật) — người dùng chốt 7 ngày (docs/implement.md 8b–8d). */
export const OVERDUE_DAYS = 7;

export const SOURCE_LABELS: Record<SignalSource, string> = {
  ATTENDANCE: 'Điểm danh',
  LMS: 'Bài trên LMS (trắc nghiệm, nộp bài)',
  ENGAGEMENT: 'Truy cập khóa học',
  COMBINED: 'Kết hợp nhiều nguồn',
};

/** Nhãn trong câu tóm tắt (giữa câu, chữ thường — giữ nguyên "LMS"). */
export const SOURCE_INLINE_LABELS: Record<SignalSource, string> = {
  ATTENDANCE: 'điểm danh',
  LMS: 'bài LMS',
  ENGAGEMENT: 'truy cập khóa học',
  COMBINED: 'kết hợp nhiều nguồn',
};

/** Nguồn của 1 luật theo tiền tố mã (docs/rules/08). */
export function sourceOf(ruleCode: string): SignalSource {
  if (ruleCode.startsWith('ATT')) return 'ATTENDANCE';
  if (ruleCode.startsWith('LMS')) return 'LMS';
  if (ruleCode.startsWith('ENG')) return 'ENGAGEMENT';
  return 'COMBINED';
}

/** Gợi ý hành động cho sinh viên theo nguồn — lời văn tích cực (docs/rules/07). */
export const STUDENT_SUGGESTIONS: Record<SignalSource, string> = {
  ATTENDANCE:
    'Tham gia đầy đủ các buổi học còn lại; nếu có lý do vắng, hãy trao đổi sớm với giảng viên học phần.',
  LMS: 'Hoàn thành các bài còn thiếu trên hệ thống học trực tuyến và nộp đúng hạn.',
  ENGAGEMENT:
    'Vào khóa học trực tuyến thường xuyên, xem tài liệu của các buổi đã học và theo kịp bài mới.',
  COMBINED: 'Hẹn gặp Cố vấn học tập để cùng lập kế hoạch học tập cho học kỳ này.',
};

const EVIDENCE_LABELS: Record<string, string> = {
  rate: 'Tỷ lệ vắng',
  dueCount: 'Số bài đã đến hạn',
  lateCount: 'Số bài nộp trễ',
  asOf: 'Tính đến ngày',
  total: 'Tổng số buổi của học phần',
  held: 'Số buổi đã điểm danh',
  absentSessions: 'Số buổi vắng',
  projected: 'Dự báo số buổi vắng tới hết học phần',
  limitPercent: 'Ngưỡng cấm thi (%)',
  untakenSessions: 'Buổi chưa điểm danh',
  suspectSessions: 'Buổi nghi lỗi (không tính là vắng)',
  lateSessions: 'Số buổi đi trễ',
  absenceStreak: 'Số buổi vắng liên tiếp',
  recentCount: 'Số bài có điểm gần nhất',
  quizzes: 'Trong đó bài trắc nghiệm',
  submitted: 'Số bài đã nộp',
  missedActivityCount: 'Số bài không nộp',
  missedStreak: 'Số bài liên tiếp không nộp',
  closeToDeadline: 'Số bài nộp sát hạn',
  onTime: 'Số bài nộp trước hạn được xét',
  fastQuizzes: 'Số bài trắc nghiệm làm quá nhanh',
  inactiveSessions: 'Số buổi không có hoạt động học',
  lastLearningDate: 'Lần cuối có hoạt động học',
  recentWeeks: 'Số tuần gần đây',
  recentDays: 'Ngày có hoạt động học (các tuần gần đây)',
  baselineWeeks: 'Số tuần trước đó',
  baselineDays: 'Ngày có hoạt động học (các tuần trước đó)',
  resources: 'Số tài liệu đã đăng',
  opened: 'Số tài liệu đã mở',
  sources: 'Số nguồn có dấu hiệu',
};

/** Danh sách mã luật kèm mức — câu lý do đã nêu nguồn và mức bằng lời nên không lặp ở bằng chứng. */
const HIDDEN_EVIDENCE_KEYS = new Set([
  'rules',
  'signals',
  // Mã bài / buổi / tuần lưu để đối chiếu nghiên cứu — Cố vấn học tập đọc lý do.
  'activities',
  'lateActivities',
  'missedActivities',
  'latestSession',
  'weeks',
  'sumBasisPoints',
]);

function formatValue(key: string, value: string | number | boolean | null): string {
  if (value === null) return '—';
  if (key === 'rate' && typeof value === 'number')
    return `${(Math.round(value * 1000) / 10).toLocaleString('vi-VN')}%`;
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  if (typeof value === 'number') return (Math.round(value * 100) / 100).toLocaleString('vi-VN');
  return String(value);
}

/** inputSnapshot → các dòng "nhãn: giá trị" dễ đọc cho Cố vấn học tập. */
export function evidenceRows(
  snapshot: Record<string, string | number | boolean | null>,
): { label: string; value: string }[] {
  const order = Object.keys(EVIDENCE_LABELS);
  const rank = (key: string) => {
    const i = order.indexOf(key);
    return i === -1 ? order.length : i;
  };
  const entries = Object.entries(snapshot)
    .filter(([key]) => !HIDDEN_EVIDENCE_KEYS.has(key))
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
  return entries.map(([key, value]) => ({
    label: EVIDENCE_LABELS[key] ?? key,
    value: formatValue(key, value),
  }));
}
