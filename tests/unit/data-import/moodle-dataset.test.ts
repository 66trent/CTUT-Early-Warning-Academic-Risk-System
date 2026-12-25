import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildMoodleDataset, type MoodleDataset } from '@/modules/data-import/moodle/dataset';
import { fetchCourseLogs, fetchCourseSnapshot } from '@/modules/data-import/moodle/fetch-course';
import { parseDatasetCsv } from '@/modules/data-import/replay/dataset-folder';
import {
  type DatasetFileKey,
  DATASET_FILE_KEYS,
} from '@/modules/data-import/teacher-files/dataset-files';
import { createFixtureMoodleClient, fixtureCourseId } from '../../helpers/moodle-fixtures';

/**
 * 2 đường lấy dữ liệu của CÙNG 1 khóa học phải ra cùng 1 bộ dữ liệu chuẩn: web service (đồng bộ
 * Moodle) và 4 file giảng viên gửi (`npm run ghep`, docs/du-lieu/HK2_2025/bo-du-lieu).
 */
const DIR = 'docs/du-lieu/HK2_2025/bo-du-lieu';
/** Cột nói về cách lấy dữ liệu, không phải nội dung. */
const PROVENANCE = ['ma_nguon', 'nguon', 'phien_ban_bo_ghep', 'nhat_ky_tu', 'nhat_ky_toi'];
const client = createFixtureMoodleClient();

async function fromWebService(moodleId: number, sectionCode: string, name: string) {
  const snapshot = await fetchCourseSnapshot(client, moodleId);
  const events = await fetchCourseLogs(client, moodleId);
  return buildMoodleDataset({
    snapshot,
    events,
    sectionCode,
    courseId: sectionCode.slice(0, -2),
    courseName: name,
    termCode: 'HK2_2025',
    resolve: (u) => (u.idnumber === 'KTPM2411912' ? null : u.idnumber || null),
    syncedAt: new Date('2026-05-17T23:59:59+07:00'),
  });
}

/** Dòng → chuỗi so sánh được (bỏ ô trống + cột nguồn gốc), chỉ của các sinh viên đang xét. */
const comparable = (rows: readonly Partial<Record<string, string>>[], students: Set<string>) =>
  rows
    .filter((r) => !r.mssv || students.has(r.mssv))
    .map((r) =>
      Object.entries(r)
        .filter(([k, v]) => v !== undefined && v !== '' && !PROVENANCE.includes(k))
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${v}`)
        .join('|'),
    )
    .sort();
const fromFiles = (section: string, key: DatasetFileKey) =>
  parseDatasetCsv(readFileSync(`${DIR}/${section}/${section}_${key}.csv`, 'utf8'));

function differences(section: string, ws: MoodleDataset) {
  const students = new Set(ws.studentIds);
  return DATASET_FILE_KEYS.filter((k) => k !== 'lop-hoc-phan').flatMap((key) => {
    const a = comparable(ws.tables[key], students);
    const b = comparable(fromFiles(section, key), students);
    return [
      ...a.filter((x) => !b.includes(x)).map((x) => `+ ${key}: ${x}`),
      ...b.filter((x) => !a.includes(x)).map((x) => `- ${key}: ${x}`),
    ];
  });
}

describe('Web service Moodle → bộ dữ liệu chuẩn', () => {
  let hdh: MoodleDataset;
  beforeAll(async () => {
    hdh = await fromWebService(fixtureCourseId('010100089102'), '010100089102', 'Hệ điều hành');
  });

  it('Hệ điều hành: trùng khít bộ dữ liệu ghép từ 4 file (mọi bảng, mọi dòng của các em đang xét)', () => {
    expect(hdh.studentIds).toHaveLength(13);
    expect(differences('010100089102', hdh)).toEqual([]);
  });

  it('Trí tuệ nhân tạo: chỉ khác ở điều 4 file không biết (gia hạn cá nhân, dấu trước lúc ghi danh)', async () => {
    const ws = await fromWebService(
      fixtureCourseId('010100089601'),
      '010100089601',
      'Trí tuệ nhân tạo',
    );
    const diff = differences('010100089601', ws);
    expect(diff.every((d) => /^\+ (han-rieng|diem-danh-buoi):/.test(d))).toBe(true);
  });

  it('sinh viên chưa có trong EWARS: bỏ qua mọi dòng, liệt kê riêng', () => {
    expect(hdh.unknownStudents.map((u) => u.idnumber)).toEqual(['KTPM2411912']);
    const rows = DATASET_FILE_KEYS.flatMap((k) => hdh.tables[k]);
    expect(rows.some((r) => r.mssv === 'KTPM2411912')).toBe(false);
  });

  it('không có họ tên, email hay địa chỉ IP trong bộ dữ liệu', () => {
    const text = JSON.stringify(hdh.tables);
    expect(text).not.toMatch(/@/);
    expect(text).not.toMatch(/\b\d{1,3}(\.\d{1,3}){3}\b/);
  });

  it('đọc nhật ký theo từng trang tới hết', () => {
    const pages = client.calls.filter(
      (c) =>
        c.fn === 'local_ewars_get_course_logs' &&
        c.params.courseid === fixtureCourseId('010100089102'),
    );
    expect(pages).toHaveLength(3);
  });
});
