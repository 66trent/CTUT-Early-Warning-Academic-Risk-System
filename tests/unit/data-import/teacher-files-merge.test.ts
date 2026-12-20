import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DATASET_PARTS } from '@/modules/data-import/types/dataset/dataset.import';
import {
  DATASET_FILE_KEYS,
  DATASET_FILES,
  type DatasetRow,
} from '@/modules/data-import/teacher-files/dataset-files';
import { mergeTeacherFiles, type MergeResult } from '@/modules/data-import/teacher-files/merge';
import { readTeacherFiles } from '@/modules/data-import/teacher-files/read-files';
import { renderReport } from '@/modules/data-import/teacher-files/report';
import { vnDate, vnIso } from '@/modules/data-import/teacher-files/time';

/**
 * Lệnh ghép 4 file (Phase 15) trên bản diễn tập: khóa Moodle 5.3 dựng bằng
 * `integrations/moodle/cli/ewars_nckh_drill.php` (dữ liệu giả), so với "đáp án" ghi lúc dựng
 * (`ket-qua-mong-doi.json`, rút gọn, không họ tên). Mốc phải đạt = kết quả bản Python cũ
 * (`docs/nckh-sv/THU_DUNG_LAI_LOP_HOC_PHAN.md`): mất đúng dữ liệu của em bị hủy ghi danh.
 */
const DIR = 'tests/fixtures/ghep-4-file';
const FILES = {
  backup: `${DIR}/sao-luu.mbz`,
  gradebook: `${DIR}/so-diem.xlsx`,
  logs: `${DIR}/nhat-ky.xlsx`,
};

interface Expected {
  sectionCode: string;
  unenrolled: string;
  sessions: { id: number; start: number; end: number }[];
  students: { mssv: string; group: number; late: boolean; enrolledAt: number }[];
  attendance: { mssv: string; sessionId: number; mark: string; at: number; self: boolean }[];
  submissions: { mssv: string; cmid: number; at: number }[];
  extensions: { mssv: string; cmid: number; until: number }[];
  quizAttempts: { mssv: string; cmid: number; start: number; finish: number; grade: number }[];
  courseViewsByDay: { mssv: string; date: string; count: number }[];
  firstResourceViews: { mssv: string; cmid: number; at: number }[];
}

const expected = JSON.parse(readFileSync(`${DIR}/ket-qua-mong-doi.json`, 'utf8')) as Expected;
const enrolledStudents = expected.students.filter((s) => s.mssv !== expected.unenrolled);
const notUnenrolled = <T extends { mssv: string }>(rows: T[]) =>
  rows.filter((r) => r.mssv !== expected.unenrolled);

async function merge(attendanceFile: string, idColumn?: string): Promise<MergeResult> {
  const { input } = await readTeacherFiles(DIR, {
    ...FILES,
    attendance: `${DIR}/${attendanceFile}`,
  });
  return mergeTeacherFiles(input, { termCode: 'HK1_2025', idColumn });
}

/** Bảng → Map theo khóa ghép. */
function index(rows: DatasetRow[], ...cols: string[]): Map<string, DatasetRow> {
  return new Map(rows.map((r) => [cols.map((c) => r[c]).join('|'), r]));
}

let full: MergeResult;
let cmidToKey: Map<number, string>;
let sessionKeyById: Map<number, string>;

beforeAll(async () => {
  full = await merge('diem-danh-day-du.xlsx');
  cmidToKey = new Map(
    [...full.tables.bai, ...full.tables['tai-lieu']].map((r) => [
      Number(r.ma_nguon),
      r.ma_bai ?? r.ma_tai_lieu ?? '',
    ]),
  );
  sessionKeyById = new Map(
    full.tables['buoi-hoc'].map((r) => [Number(r.ma_nguon), r.ma_buoi ?? '']),
  );
}, 120_000);

describe('Bộ dữ liệu chuẩn khớp loại nhập COURSE_DATASET', () => {
  it('cột của 14 file = cột khai báo của từng phần, cùng thứ tự nạp', () => {
    expect(DATASET_FILE_KEYS).toEqual(DATASET_PARTS.map((p) => p.key));
    for (const part of DATASET_PARTS) {
      const columns = DATASET_FILES[part.key as keyof typeof DATASET_FILES];
      expect([...columns].sort(), part.key).toEqual(
        [...part.requiredColumns, ...part.optionalColumns].sort(),
      );
    }
  });

  it('mọi dòng đầu ra đọc được bằng parseRow của loại nhập (không lỗi định dạng)', () => {
    for (const part of DATASET_PARTS) {
      const rows = full.tables[part.key as keyof typeof DATASET_FILES];
      const bad = rows
        .map((r) => ({ r, parsed: part.parseRow(r, { decimalComma: false }) }))
        .filter((x) => !x.parsed.ok);
      expect(bad.slice(0, 3), part.key).toEqual([]);
    }
  });

  it('không có họ tên / email / IP trong bộ dữ liệu chuẩn', () => {
    const text = JSON.stringify(full.tables);
    expect(text).not.toMatch(/@|example\.invalid|\b10\.20\.\d+\.\d+\b/);
  });
});

describe('Cấu trúc khóa', () => {
  it('lớp học phần, 17 buổi đúng giờ, 15 nộp bài + 2 trắc nghiệm đúng hạn, 2 nhóm', () => {
    expect(full.checks.hasErrors).toBe(false);
    expect(full.tables['lop-hoc-phan'][0]).toMatchObject({
      ma_lop_hoc_phan: expected.sectionCode,
      hoc_ky: 'HK1_2025',
      nguon: 'TEACHER_FILES',
      so_bai_ca_ky: '17',
    });
    expect(full.tables['buoi-hoc'].map((r) => [Number(r.ma_nguon), r.bat_dau])).toEqual(
      expected.sessions.map((s) => [s.id, vnIso(s.start)]),
    );
    expect(full.tables['buoi-hoc'].map((r) => r.thoi_luong_phut)).toEqual(
      expected.sessions.map((s) => String((s.end - s.start) / 60)),
    );
    const types = full.tables.bai.map((r) => r.loai);
    expect([types.filter((t) => t === 'ASSIGNMENT').length, types.length]).toEqual([15, 17]);
    expect(new Set(full.tables.nhom.map((r) => r.ma_nhom)).size).toBe(2);
    expect(full.tables['ky-hieu-diem-danh'].map((r) => r.ky_hieu).sort()).toEqual([
      'A',
      'E',
      'L',
      'P',
    ]);
  });

  it('bài trong mục "Thực hành nhóm k" áp cho nhóm k (đoán theo tên mục, có cảnh báo)', () => {
    const grouped = full.tables.bai.filter((r) => r.ap_dung);
    expect(grouped).toHaveLength(8);
    expect(full.checks.items.map((i) => i.code)).toContain('GROUP_GUESSED_FROM_SECTION');
  });
});

describe('Dữ liệu theo sinh viên — so với đáp án diễn tập', () => {
  it('ghi danh + nhóm: đúng 59/60 (thiếu đúng em bị hủy ghi danh)', () => {
    const enrol = index(full.tables['ghi-danh'], 'mssv');
    const okEnrol = expected.students.filter(
      (s) => enrol.get(s.mssv)?.ghi_danh_luc === vnIso(s.enrolledAt),
    );
    expect(okEnrol.length).toBe(59);
    expect(enrol.has(expected.unenrolled)).toBe(false);
    const groupName = (n: number) => `nhom thuc hanh ${n}`;
    const members = index(full.tables.nhom, 'mssv');
    const okGroup = enrolledStudents.filter(
      (s) => members.get(s.mssv)?.ma_nhom === groupName(s.group),
    );
    expect(okGroup.length).toBe(59);
  });

  it('điểm danh: 997/1014 trạng thái đúng, không dòng thừa; giờ tự bấm đúng 780/780', () => {
    const rows = index(full.tables['diem-danh-buoi'], 'mssv', 'ma_buoi');
    const want = notUnenrolled(expected.attendance);
    const ok = want.filter(
      (a) => rows.get(`${a.mssv}|${sessionKeyById.get(a.sessionId)}`)?.ky_hieu === a.mark,
    );
    expect([ok.length, rows.size]).toEqual([997, 997]);
    const self = want.filter((a) => a.self);
    const selfOk = self.filter((a) => {
      const row = rows.get(`${a.mssv}|${sessionKeyById.get(a.sessionId)}`);
      return row?.tu_bam === '1' && row.ghi_luc === vnIso(a.at);
    });
    // Đáp án có 782 lượt tự bấm, 2 lượt của em bị hủy ghi danh → 780 lượt phải đúng giờ.
    expect([self.length, selfOk.length]).toEqual([780, 780]);
  });

  it('em đăng ký muộn: không có dòng điểm danh của buổi trước lúc ghi danh', () => {
    const late = expected.students.filter((s) => s.late);
    expect(late.length).toBe(3);
    const startOf = new Map(
      full.tables['buoi-hoc'].map((r) => [r.ma_buoi, Date.parse(r.bat_dau ?? '')]),
    );
    for (const s of late) {
      const before = full.tables['diem-danh-buoi'].filter(
        (r) => r.mssv === s.mssv && (startOf.get(r.ma_buoi) ?? 0) < s.enrolledAt * 1000,
      );
      expect(before, s.mssv).toEqual([]);
    }
  });

  it('nộp bài: giờ nộp lần đầu ≥ 499/500, không nộp thừa; gia hạn chỉ báo cáo', () => {
    const rows = index(full.tables['nop-bai'], 'mssv', 'ma_bai');
    const want = notUnenrolled(expected.submissions);
    const ok = want.filter(
      (n) => rows.get(`${n.mssv}|${cmidToKey.get(n.cmid)}`)?.nop_lan_dau === vnIso(n.at),
    );
    expect(ok.length).toBeGreaterThanOrEqual(want.length - 1);
    expect(rows.size).toBe(want.length);
    expect(full.tables['han-rieng']).toEqual([]);
    const ext = full.checks.items.find((i) => i.code === 'EXTENSION_GRANTED');
    expect(ext?.details.join()).toContain(expected.extensions[0]?.mssv ?? '?');
  });

  it('trắc nghiệm: giờ bắt đầu / nộp 98/98, điểm sổ điểm khớp lượt làm 98/98', () => {
    const rows = index(full.tables['luot-trac-nghiem'], 'mssv', 'ma_bai');
    const want = notUnenrolled(expected.quizAttempts);
    const ok = want.filter((q) => {
      const r = rows.get(`${q.mssv}|${cmidToKey.get(q.cmid)}`);
      return r?.bat_dau === vnIso(q.start) && r.nop_luc === vnIso(q.finish);
    });
    expect([ok.length, rows.size]).toEqual([98, 98]);
    const grades = index(full.tables['diem-bai'], 'mssv', 'ma_bai');
    const gradeOk = want.filter(
      (q) => Number(grades.get(`${q.mssv}|${cmidToKey.get(q.cmid)}`)?.diem) === q.grade,
    );
    expect(gradeOk.length).toBe(98);
  });

  it('truy cập theo ngày: số lần xem trang khóa đúng mọi (em, ngày) của 59 em', () => {
    const rows = index(full.tables['truy-cap-ngay'], 'mssv', 'ngay');
    const want = notUnenrolled(expected.courseViewsByDay);
    const bad = want.filter(
      (v) => rows.get(`${v.mssv}|${v.date}`)?.xem_trang_khoa !== String(v.count),
    );
    expect(bad.slice(0, 5)).toEqual([]);
    expect(full.tables['truy-cap-ngay'].every((r) => vnDate(Date.parse(r.ngay ?? '') / 1000))).toBe(
      true,
    );
  });

  it('mở tài liệu lần đầu: đúng giờ cho mọi (em, tài liệu) của 59 em', () => {
    const rows = index(full.tables['mo-tai-lieu'], 'mssv', 'ma_tai_lieu');
    const want = notUnenrolled(expected.firstResourceViews);
    const bad = want.filter(
      (v) => rows.get(`${v.mssv}|${cmidToKey.get(v.cmid)}`)?.mo_lan_dau !== vnIso(v.at),
    );
    expect(bad.slice(0, 5)).toEqual([]);
    expect(rows.size).toBe(want.length);
  });

  it('em bị hủy ghi danh: báo cáo nêu "có nhật ký mà không có trong điểm danh"', () => {
    const item = full.checks.items.find((i) => i.code === 'LOG_WITHOUT_ATTENDANCE');
    expect(item?.details).toHaveLength(1);
    expect(item?.details[0]).toContain('hủy ghi danh');
    const report = renderReport(full, { 'Sao lưu': FILES.backup });
    expect(report).toContain('LOG_WITHOUT_ATTENDANCE');
    expect(report).toContain('| `diem-danh-buoi.csv` | 997 |');
  });
});

describe('Biến thể file điểm danh', () => {
  it('có cột nhóm: kết quả như file đầy đủ', async () => {
    const withGroups = await merge('diem-danh-kem-nhom.xlsx');
    expect(withGroups.tables['diem-danh-buoi']).toEqual(full.tables['diem-danh-buoi']);
    expect(withGroups.tables.nhom).toEqual(full.tables.nhom);
  }, 120_000);

  it('không có cột mã: ghép theo họ tên với sổ điểm, KHÔNG ghép sai; tên trùng bị bỏ + cảnh báo', async () => {
    const byName = await merge('diem-danh-chi-ten.xlsx');
    expect(byName.summary.idSource).toBe('NAME_MATCH');
    const fullRows = index(full.tables['diem-danh-buoi'], 'mssv', 'ma_buoi');
    const rows = byName.tables['diem-danh-buoi'];
    const wrong = rows.filter((r) => fullRows.get(`${r.mssv}|${r.ma_buoi}`)?.ky_hieu !== r.ky_hieu);
    expect(wrong).toEqual([]);
    const students = new Set(rows.map((r) => r.mssv));
    expect(students.size).toBeGreaterThanOrEqual(57);
    expect(byName.checks.items.map((i) => i.code)).toContain('NAME_MATCH_UNRESOLVED');
  }, 120_000);
});
