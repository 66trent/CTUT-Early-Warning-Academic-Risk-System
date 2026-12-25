/**
 * Câu chữ + quy ước hiển thị của trang Kết nối Moodle (docs/rules/07). Hàm thuần, dùng được ở cả server
 * lẫn trình duyệt.
 */
import type { MoodleChanges } from '@/db/entities/moodle-sync-run.entity';
import type { MoodleSyncTrigger } from '@/db/enums';

export const MOODLE_RANGES = ['24h', '7d', 'term'] as const;
export type MoodleRange = (typeof MOODLE_RANGES)[number];
export const RANGE_LABELS: Record<MoodleRange, string> = {
  '24h': '24 giờ qua',
  '7d': '7 ngày qua',
  term: 'Cả học kỳ',
};

export const TRIGGER_LABELS: Record<MoodleSyncTrigger, string> = {
  MANUAL: 'Admin bấm đồng bộ',
  EVENT: 'Moodle vừa báo có thay đổi',
  SCHEDULED: 'Dò định kỳ 10 phút',
  NIGHTLY: 'Đọc đầy đủ mỗi đêm',
  DUE_DATE: 'Đến hạn nộp bài',
};

export type ChangeCounts = Omit<MoodleChanges, 'items'>;

/** "2 lượt điểm danh, 1 bài nộp" — chỉ nêu phần có thay đổi. */
export function describeChanges(c: ChangeCounts): string {
  const parts = [
    [c.attendance, 'lượt điểm danh'],
    [c.newSessions, 'buổi học mới'],
    [c.submissions, 'bài nộp'],
    [c.attempts, 'lượt làm trắc nghiệm'],
    [c.grades, 'điểm bài'],
    [c.newActivities, 'bài mới'],
    [c.dueChanged, 'bài đổi hạn nộp'],
    [c.newStudents, 'sinh viên mới'],
  ] as const;
  const text = parts.filter(([n]) => n > 0).map(([n, label]) => `${n} ${label}`);
  if (text.length > 0) return text.join(', ');
  return c.accessDays > 0
    ? 'Cập nhật lượt truy cập khóa học'
    : 'Dữ liệu giống trong hệ thống, không có gì thay đổi';
}

/** Khoảng thời gian ngắn: "48 giây", "2 phút 05 giây", "1 giờ 10 phút". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} giây`;
  if (s < 3600) {
    const rest = s % 60;
    return `${Math.floor(s / 60)} phút${rest ? ` ${String(rest).padStart(2, '0')} giây` : ''}`;
  }
  const minutes = Math.round((s % 3600) / 60);
  return `${Math.floor(s / 3600)} giờ${minutes ? ` ${minutes} phút` : ''}`;
}

export interface CompareCounts {
  students: number;
  sessions: number;
  activities: number;
}
export type CompareVerdict = 'MATCH' | 'MISSING' | 'EXTRA';

/** So số đếm 2 bên. Thiếu 1 mục là "Thiếu" dù mục khác dư (thiếu dữ liệu nguy hiểm hơn). */
export function compareCounts(moodle: CompareCounts, ewars: CompareCounts): CompareVerdict {
  const keys = ['students', 'sessions', 'activities'] as const;
  if (keys.some((k) => ewars[k] < moodle[k])) return 'MISSING';
  return keys.some((k) => ewars[k] > moodle[k]) ? 'EXTRA' : 'MATCH';
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
