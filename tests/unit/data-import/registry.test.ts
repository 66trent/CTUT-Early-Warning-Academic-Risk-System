import { describe, expect, it } from 'vitest';
import { allImportTypes, getImportDefinition } from '@/modules/data-import/types/registry';

describe('Loại nhập (docs/rules/12)', () => {
  it('Admin chỉ nhập Danh sách sinh viên và Bộ dữ liệu của lớp học phần', () => {
    expect(allImportTypes().map((t) => t.dataType)).toEqual(['STUDENT', 'COURSE_DATASET']);
  });

  it('4 loại nhập của bản 2 không còn định nghĩa', () => {
    for (const type of ['ATTENDANCE_SUMMARY', 'LMS_QUIZ', 'LMS_ASSIGNMENT', 'COURSE_RESULT']) {
      expect(getImportDefinition(type)).toBeNull();
    }
  });
});
