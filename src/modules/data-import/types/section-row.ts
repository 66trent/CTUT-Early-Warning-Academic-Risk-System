import { type Term } from '@/db/entities/term.entity';
import { formatVnDateTime } from '@/lib/dates';
import { type RowError } from './definition';

/** 1 cặp (sinh viên, học phần) kèm lớp học phần — đủ để tìm hoặc tạo `Enrollment`. */
export interface EnrollmentPair {
  studentId: string;
  courseId: string;
  sectionCode: string;
  /** Tên học phần — dùng khi tự tạo `Course`. */
  courseName: string | null;
}

export const pairKey = (row: { studentId: string; courseId: string }) =>
  `${row.studentId}|${row.courseId}`;

/**
 * Mã học phần từ mã lớp học phần: bỏ 2 ký tự cuối (VD `010100240802` → `0101002408`).
 * Giả định chưa xác nhận chính thức (docs/rules/12) — màn xem trước ghi "tự suy".
 */
export function deriveCourseCode(sectionCode: string): string {
  return sectionCode.slice(0, -2);
}

/** Kiểm tra thời điểm nằm trong thời gian học kỳ (cả 2 đầu). */
export function isWithinTerm(at: Date, term: Pick<Term, 'startDate' | 'endDate'>): boolean {
  return at.getTime() >= term.startDate.getTime() && at.getTime() <= term.endDate.getTime();
}

/** Lỗi `TERM_MISMATCH` cho bài có hạn nộp (ISO) nằm ngoài học kỳ — bài của học kỳ khác. */
export function dueOutsideTerm(dueAt: string, term: Pick<Term, 'termName'>): RowError {
  return {
    reason: 'TERM_MISMATCH',
    detail: `Hạn nộp ${formatVnDateTime(dueAt)} nằm ngoài thời gian ${term.termName}, có thể là bài của học kỳ khác.`,
  };
}
