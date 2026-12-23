/**
 * Dựng bộ dữ liệu chuẩn (docs/rules/12) của 1 lớp học phần từ mô tả ngắn, cho test tích hợp: mỗi
 * sinh viên 1 chuỗi điểm danh theo buổi, 1 chuỗi tình trạng nộp theo bài — đọc test là tính tay được.
 */
import {
  type DatasetFileKey,
  type DatasetTables,
  DATASET_FILE_KEYS,
  emptyTables,
  toCsv,
} from '@/modules/data-import/teacher-files/dataset-files';

const DAY = 24 * 3600 * 1000;
const VN_OFFSET = 7 * 3600 * 1000;

/** ISO giờ Việt Nam: `2025-08-21T07:00:00+07:00`. */
const iso = (ms: number) => `${new Date(ms + VN_OFFSET).toISOString().slice(0, 19)}+07:00`;
const ms = (local: string) => new Date(`${local}:00+07:00`).getTime();

export interface WorkSpec {
  name: string;
  type: 'QUIZ' | 'ASSIGNMENT';
  /** Hạn nộp giờ Việt Nam, VD `2025-09-14T23:59`. */
  due: string;
}

export interface StudentSpec {
  /** Ký hiệu từng buổi đã điểm danh (`P` `L` `E` `A`). Bỏ trống = có mặt mọi buổi. */
  marks?: string;
  /** Từng bài: `Y` nộp đúng hạn, `L` nộp trễ 2 ngày, `-` chưa nộp. Bỏ trống = nộp đủ đúng hạn. */
  works?: string;
  /** Điểm (thang 10) mọi bài đã nộp; mặc định 8. */
  score?: number;
  /** Số buổi đầu có học trên Moodle trong ngày; mặc định mọi buổi đã điểm danh. */
  learnedSessions?: number;
}

export interface SectionSpec {
  code: string;
  name: string;
  /** Buổi đầu, giờ Việt Nam; các buổi sau cách đều 1 tuần. */
  firstSession: string;
  sessionCount: number;
  /** Số buổi đã điểm danh (buổi sau đó chưa có trạng thái). */
  taken: number;
  works: readonly WorkSpec[];
  /** MSSV có trong lớp → điểm khác mặc định. */
  students: Readonly<Record<string, StudentSpec>>;
  /** Có nhật ký truy cập tới ngày này; bỏ trống = lớp chưa có nhật ký (nhóm truy cập chưa đủ dữ liệu). */
  logsUntil?: string;
}

const workKey = (w: WorkSpec) => `${w.type}|${w.name.toLowerCase()}|${w.due}`;

export function buildSection(s: SectionSpec): DatasetTables {
  const t = emptyTables();
  const base = { ma_lop_hoc_phan: s.code };
  const starts = Array.from({ length: s.sessionCount }, (_, i) => ms(s.firstSession) + i * 7 * DAY);
  const sessionKey = (start: number) => iso(start).slice(0, 16);
  t['lop-hoc-phan'].push({
    ...base,
    ten_hoc_phan: s.name,
    nguon: 'TEACHER_FILES',
    so_bai_ca_ky: String(s.works.length),
    ...(s.logsUntil
      ? { nhat_ky_tu: iso(starts[0] - 7 * DAY), nhat_ky_toi: `${s.logsUntil}T23:59:59+07:00` }
      : {}),
  });
  for (const start of starts) {
    t['buoi-hoc'].push({
      ...base,
      ma_buoi: sessionKey(start),
      bat_dau: iso(start),
      thoi_luong_phut: '150',
    });
  }
  for (const [ky_hieu, mo_ta] of [
    ['P', 'Present'],
    ['L', 'Late'],
    ['E', 'Excused'],
    ['A', 'Absent'],
  ] as const) {
    t['ky-hieu-diem-danh'].push({ ...base, ky_hieu, mo_ta });
  }
  for (const w of s.works) {
    t.bai.push({
      ...base,
      ma_bai: workKey(w),
      loai: w.type,
      ten_bai: w.name,
      han_nop: iso(ms(w.due)),
      mo_tu: iso(ms(w.due) - 5 * DAY),
      them_luc: iso(ms(w.due) - 5 * DAY),
      diem_toi_da: '10',
    });
  }
  for (const [mssv, spec] of Object.entries(s.students)) {
    addStudent(t, s, { ...base, mssv }, spec, starts.slice(0, s.taken), sessionKey);
  }
  return t;
}

function addStudent(
  t: DatasetTables,
  s: SectionSpec,
  who: { ma_lop_hoc_phan: string; mssv: string },
  spec: StudentSpec,
  taken: readonly number[],
  sessionKey: (start: number) => string,
): void {
  t['ghi-danh'].push({ ...who });
  taken.forEach((start, i) => {
    t['diem-danh-buoi'].push({
      ...who,
      ma_buoi: sessionKey(start),
      ky_hieu: spec.marks?.[i] ?? 'P',
      tu_bam: '0',
    });
  });
  s.works.forEach((w, i) => {
    const state = spec.works?.[i] ?? 'Y';
    if (state === '-') return;
    const done = ms(w.due) + (state === 'L' ? 2 : -1) * DAY;
    if (w.type === 'QUIZ') {
      t['luot-trac-nghiem'].push({
        ...who,
        ma_bai: workKey(w),
        lan_thu: '1',
        bat_dau: iso(done - 20 * 60 * 1000),
        nop_luc: iso(done),
      });
    } else {
      t['nop-bai'].push({
        ...who,
        ma_bai: workKey(w),
        nop_lan_dau: iso(done),
        sua_lan_cuoi: iso(done),
      });
    }
    t['diem-bai'].push({
      ...who,
      ma_bai: workKey(w),
      diem: String(spec.score ?? 8),
      diem_toi_da: '10',
      cham_luc: iso(done + DAY),
    });
  });
  if (!s.logsUntil) return;
  for (const start of taken.slice(0, spec.learnedSessions ?? taken.length)) {
    t['truy-cap-ngay'].push({
      ...who,
      ngay: iso(start).slice(0, 10),
      thao_tac_hoc: '3',
      xem_trang_khoa: '1',
      thao_tac_diem_danh: '1',
      tong_su_kien: '5',
      hoc_dau_luc: iso(start),
      hoc_cuoi_luc: iso(start + 2 * 3600 * 1000),
    });
  }
}

/** Bảng → file tải lên (tiền tố `tst-` để `cleanupImportBatches` dọn được); bỏ bảng trống. */
export function sectionFiles(
  code: string,
  tables: DatasetTables,
  only: readonly DatasetFileKey[] = DATASET_FILE_KEYS,
): { fileName: string; data: Buffer }[] {
  return only
    .filter((key) => tables[key].length > 0)
    .map((key) => ({
      fileName: `tst-${code}_${key}.csv`,
      data: Buffer.from(toCsv(key, tables[key]), 'utf8'),
    }));
}
