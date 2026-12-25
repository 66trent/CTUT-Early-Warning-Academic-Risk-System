import { describe, expect, it } from 'vitest';
import {
  compareCounts,
  describeChanges,
  formatDuration,
  median,
} from '@/modules/data-import/moodle-presentation';
import {
  type CurrentSection,
  diffSection,
} from '@/modules/data-import/services/moodle-changes.service';
import { matchCourse } from '@/modules/data-import/services/moodle-rule.service';
import {
  DATASET_FILE_KEYS,
  type DatasetTables,
} from '@/modules/data-import/teacher-files/dataset-files';
import { automaticAsOf } from '@/modules/rule-engine/services/evaluation-run.service';

const tables = (t: Partial<DatasetTables>): DatasetTables =>
  ({ ...Object.fromEntries(DATASET_FILE_KEYS.map((k) => [k, []])), ...t }) as DatasetTables;
const T = '2026-03-02T07:00:00+07:00';
const current: CurrentSection = {
  students: new Set(['SV1']),
  sessions: new Set(['B1']),
  activities: new Map([['Q1', Date.parse(T)]]),
  marks: new Map([['SV1|B1', 'P']]),
  attempts: new Map([['SV1|Q1|1', Date.parse(T)]]),
  submissions: new Map(),
  grades: new Map([['SV1|Q1', 7.5]]),
  days: new Map([['SV1|2026-03-02', 4]]),
};
const same = tables({
  'ghi-danh': [{ mssv: 'SV1' }],
  'buoi-hoc': [{ ma_buoi: 'B1', bat_dau: T }],
  bai: [{ ma_bai: 'Q1', ten_bai: 'Trắc nghiệm 1', han_nop: T }],
  'diem-danh-buoi': [{ mssv: 'SV1', ma_buoi: 'B1', ky_hieu: 'P' }],
  'luot-trac-nghiem': [{ mssv: 'SV1', ma_bai: 'Q1', lan_thu: '1', nop_luc: T }],
  'diem-bai': [{ mssv: 'SV1', ma_bai: 'Q1', diem: '7.50' }],
  'truy-cap-ngay': [{ mssv: 'SV1', ngay: '2026-03-02', tong_su_kien: '4' }],
});

describe('Phase 18b: thay đổi của 1 lớp', () => {
  it('dữ liệu giống hệ thống (khác cách viết số, múi giờ) → không có thay đổi', () => {
    const utc = '2026-03-02T00:00:00Z';
    const changes = diffSection(
      { ...same, bai: [{ ma_bai: 'Q1', ten_bai: 'Trắc nghiệm 1', han_nop: utc }] },
      current,
    );
    expect(changes).toEqual({
      first: false,
      attendance: 0,
      submissions: 0,
      attempts: 0,
      grades: 0,
      newStudents: 0,
      newSessions: 0,
      newActivities: 0,
      dueChanged: 0,
      accessDays: 0,
      items: [],
    });
  });

  it('điểm danh đổi P → A, nộp bài mới, điểm đổi: nêu đúng trước / sau', () => {
    const changes = diffSection(
      {
        ...same,
        'diem-danh-buoi': [{ mssv: 'SV1', ma_buoi: 'B1', ky_hieu: 'A' }],
        'nop-bai': [{ mssv: 'SV1', ma_bai: 'Q1', nop_lan_dau: T, sua_lan_cuoi: '' }],
        'diem-bai': [{ mssv: 'SV1', ma_bai: 'Q1', diem: '4' }],
      },
      current,
    );
    expect(changes.items).toEqual([
      { studentId: 'SV1', kind: 'ATTENDANCE', target: T, before: 'P', after: 'A' },
      {
        studentId: 'SV1',
        kind: 'SUBMISSION',
        target: 'Trắc nghiệm 1',
        before: null,
        after: new Date(T).toISOString(),
      },
      { studentId: 'SV1', kind: 'GRADE', target: 'Trắc nghiệm 1', before: '7.5', after: '4' },
    ]);
    expect(describeChanges(changes)).toBe('1 lượt điểm danh, 1 bài nộp, 1 điểm bài');
  });

  it('lớp chưa có gì trong hệ thống → "lần đầu", không liệt kê từng em', () => {
    const empty: CurrentSection = {
      students: new Set(),
      sessions: new Set(),
      activities: new Map(),
      marks: new Map(),
      attempts: new Map(),
      submissions: new Map(),
      grades: new Map(),
      days: new Map(),
    };
    expect(diffSection(same, empty)).toMatchObject({ first: true, attendance: 1, items: [] });
  });
});

describe('Phase 18b: câu chữ và đối chiếu', () => {
  it('đối chiếu: thiếu 1 mục là Thiếu dù mục khác dư', () => {
    const base = { students: 70, sessions: 15, activities: 13 };
    expect(compareCounts(base, base)).toBe('MATCH');
    expect(compareCounts(base, { ...base, activities: 14 })).toBe('EXTRA');
    expect(compareCounts(base, { students: 71, sessions: 14, activities: 13 })).toBe('MISSING');
  });

  it('thời lượng và trung vị', () => {
    expect([48, 125, 3600, 4200].map(formatDuration)).toEqual([
      '48 giây',
      '2 phút 05 giây',
      '1 giờ',
      '1 giờ 10 phút',
    ]);
    expect([median([]), median([5, 1, 3]), median([4, 2])]).toEqual([null, 3, 3]);
  });
});

describe('Phase 18b: quy tắc nhận lớp và mốc đánh giá tự động', () => {
  const term = {
    startDate: new Date('2026-01-05T00:00:00+07:00'),
    endDate: new Date('2026-05-17T23:59:59+07:00'),
  };
  const course = { categoryIds: [1, 5], idnumber: '010100089102', startDate: '2026-01-05' };

  it('đủ 3 điều kiện mới nhận; nêu đúng điều kiện còn vướng', () => {
    expect(matchCourse(course, [1], term)).toBe('MATCH');
    expect(matchCourse(course, null, term)).toBe('MATCH');
    expect(matchCourse(course, [7], term)).toBe('OTHER_CATEGORY');
    expect(matchCourse({ ...course, idnumber: '0101000891' }, [5], term)).toBe('NO_CODE');
    expect(matchCourse({ ...course, startDate: null }, [5], term)).toBe('NO_START_DATE');
    expect(matchCourse({ ...course, startDate: '2026-05-18' }, [5], term)).toBe('OUTSIDE_TERM');
  });

  it('mốc tự động = bây giờ, học kỳ đã kết thúc → hết ngày cuối học kỳ', () => {
    const during = new Date('2026-03-01T10:00:00+07:00');
    expect(automaticAsOf(term, during)).toEqual(during);
    expect(automaticAsOf(term, new Date('2026-12-23T10:00:00+07:00'))).toEqual(
      new Date('2026-05-17T23:59:59.999+07:00'),
    );
  });
});
