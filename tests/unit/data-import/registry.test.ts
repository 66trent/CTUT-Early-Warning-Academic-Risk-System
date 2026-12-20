import { describe, expect, it } from 'vitest';
import {
  allImportTypes,
  availableImportTypes,
  getImportDefinition,
  isRetiredImportType,
} from '@/modules/data-import/types/registry';

const RETIRED = ['ATTENDANCE_SUMMARY', 'LMS_QUIZ', 'LMS_ASSIGNMENT', 'COURSE_RESULT'];

describe('Loại nhập đã ngừng tự tải lên (docs/rules/12, 2026-12-20)', () => {
  it('form nhập chỉ còn Danh sách sinh viên + Bộ dữ liệu chuẩn', () => {
    expect(availableImportTypes().map((t) => t.dataType)).toEqual(['STUDENT', 'COURSE_DATASET']);
  });

  it('bộ lọc lịch sử vẫn có mọi loại (lô Moodle / lô cũ mang loại đã ngừng)', () => {
    const all = allImportTypes().map((t) => t.dataType);
    for (const type of RETIRED) expect(all).toContain(type);
  });

  it('loại đã ngừng vẫn còn định nghĩa — đồng bộ Moodle, demo:load ghi qua đó', () => {
    for (const type of RETIRED) {
      expect(isRetiredImportType(type)).toBe(true);
      expect(getImportDefinition(type)).not.toBeNull();
    }
    expect(isRetiredImportType('STUDENT')).toBe(false);
    expect(isRetiredImportType('COURSE_DATASET')).toBe(false);
  });
});
