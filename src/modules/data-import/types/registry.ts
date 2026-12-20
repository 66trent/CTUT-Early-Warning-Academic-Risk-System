import { type ImportDataType } from '@/db/enums';
import { type AnyImportDefinition, type ImportTypeInfo } from './definition';
import { attendanceImport } from './attendance.import';
import { courseResultImport } from './course-result.import';
import { datasetImport } from './dataset/dataset.import';
import { lmsAssignmentImport } from './lms-assignment.import';
import { lmsQuizImport } from './lms-quiz.import';
import { studentImport } from './student.import';

/**
 * Registry DUY NHẤT các loại nhập (docs/rules/12), theo thứ tự nạp trong quy trình vận hành.
 * Khung nhập chỉ duyệt registry — thêm loại = thêm 1 file + 1 dòng ở đây.
 */
const DEFINITIONS: Record<ImportDataType, AnyImportDefinition> = {
  STUDENT: studentImport,
  ATTENDANCE_SUMMARY: attendanceImport,
  LMS_QUIZ: lmsQuizImport,
  LMS_ASSIGNMENT: lmsAssignmentImport,
  COURSE_RESULT: courseResultImport,
  COURSE_DATASET: datasetImport,
};

/**
 * Loại nhập file bản 2 đã NGỪNG cho Admin tự tải lên (người dùng chốt 2026-12-20, docs/rules/12):
 * ẩn khỏi form, file mẫu, trang Bắt đầu; Server Action từ chối. Code giữ lại vì đồng bộ Moodle
 * bản 2, `demo:load` và test vẫn ghi qua các loại này — xóa hẳn sau Phase 18.
 */
const RETIRED_TYPES: ReadonlySet<ImportDataType> = new Set<ImportDataType>([
  'ATTENDANCE_SUMMARY',
  'LMS_QUIZ',
  'LMS_ASSIGNMENT',
  'COURSE_RESULT',
]);

export function getImportDefinition(dataType: string): AnyImportDefinition | null {
  return DEFINITIONS[dataType as ImportDataType] ?? null;
}

export function isRetiredImportType(dataType: string): boolean {
  return RETIRED_TYPES.has(dataType as ImportDataType);
}

/** Loại Admin còn được tự tải lên (form nhập, file mẫu, trang Bắt đầu). */
export function availableImportTypes(): ImportTypeInfo[] {
  return allImportTypes().filter((t) => !isRetiredImportType(t.dataType));
}

/** Mọi loại kể cả loại đã ngừng — cho bộ lọc lịch sử (lô Moodle / lô cũ vẫn mang loại cũ). */
export function allImportTypes(): ImportTypeInfo[] {
  return Object.values(DEFINITIONS).map((d) => ({
    dataType: d.dataType,
    label: d.label,
    requiresTerm: d.requiresTerm,
    templatePath: d.templatePath,
  }));
}
