import {
  DATASET_FILE_KEYS,
  type DatasetFileKey,
  type DatasetRow,
  type DatasetTables,
} from '../teacher-files/dataset-files';
import { vnIso } from '../teacher-files/time';

/**
 * Cắt bộ dữ liệu chuẩn tới `asOf` = hết tuần k (Phase 16, bảng cắt ở docs/rules/12). Hàm thuần:
 * giữ dòng đã phát sinh đến `asOf`, xóa cột thời điểm sau `asOf` (lượt trắc nghiệm đang làm, lần sửa
 * bài sau mốc), ghi `hoc_ky` = học kỳ chạy lại. Ô thời gian trống = nguồn không có → giữ theo bảng.
 * Ô hỏng / tham chiếu không có trong bộ dữ liệu → GIỮ để đường nạp báo lỗi (không tự sửa dữ liệu).
 */
export function sliceDataset(tables: DatasetTables, asOf: Date, termCode: string): DatasetTables {
  const cut = new Cutoff(asOf);
  const section = (r: DatasetRow) => (r.ma_lop_hoc_phan ?? '').trim().toUpperCase();
  const ref = (r: DatasetRow, col: string) => `${section(r)}|${(r[col] ?? '').trim()}`;
  // Em ghi danh SAU mốc: chưa vào khóa → mọi dòng của em (kể cả nhóm) chưa tồn tại.
  const late = new Set(
    tables['ghi-danh'].filter((r) => cut.after(r.ghi_danh_luc)).map((r) => ref(r, 'mssv')),
  );
  const notLate = (r: DatasetRow) => !late.has(ref(r, 'mssv'));
  const kept = (all: DatasetRow[], rows: DatasetRow[], col: string) => {
    const allIds = new Set(all.map((r) => ref(r, col)));
    const keptIds = new Set(rows.map((r) => ref(r, col)));
    // Tham chiếu tới dòng bị cắt → bỏ; tới mã không có trong bộ dữ liệu → giữ (đường nạp báo lỗi).
    return (r: DatasetRow, refCol = col) =>
      keptIds.has(ref(r, refCol)) || !allIds.has(ref(r, refCol));
  };

  const sessions = tables['buoi-hoc'].filter((r) => cut.notAfter(r.tao_luc));
  const sessionStart = new Map(sessions.map((r) => [ref(r, 'ma_buoi'), r.bat_dau ?? '']));
  const sessionKept = kept(tables['buoi-hoc'], sessions, 'ma_buoi');
  const activities = tables.bai.filter((r) => cut.notAfter(r.them_luc));
  const activityKept = kept(tables.bai, activities, 'ma_bai');
  const resources = tables['tai-lieu'].filter((r) => cut.notAfter(r.dang_luc));
  const resourceKept = kept(tables['tai-lieu'], resources, 'ma_tai_lieu');
  const asOfDate = vnIso(Math.floor(asOf.getTime() / 1000)).slice(0, 10);

  const out: DatasetTables = {
    'lop-hoc-phan': tables['lop-hoc-phan'].map((r) => sliceSection(r, cut, termCode)),
    'ghi-danh': tables['ghi-danh'].filter((r) => cut.notAfter(r.ghi_danh_luc)),
    nhom: tables.nhom.filter((r) => !(r.mssv ?? '').trim() || notLate(r)),
    'buoi-hoc': sessions,
    'ky-hieu-diem-danh': tables['ky-hieu-diem-danh'],
    'diem-danh-buoi': tables['diem-danh-buoi'].filter(
      (r) =>
        sessionKept(r) &&
        cut.notAfter(sessionStart.get(ref(r, 'ma_buoi'))) &&
        cut.notAfter(r.ghi_luc),
    ),
    bai: activities,
    'han-rieng': tables['han-rieng'].filter((r) => activityKept(r) && cut.notAfter(r.dat_luc)),
    'luot-trac-nghiem': tables['luot-trac-nghiem']
      .filter((r) => activityKept(r) && cut.notAfter(r.bat_dau))
      .map((r) => (cut.after(r.nop_luc) ? { ...r, nop_luc: '' } : r)),
    'nop-bai': tables['nop-bai']
      .filter((r) => activityKept(r) && cut.notAfter(firstFilled(r.nop_lan_dau, r.sua_lan_cuoi)))
      .map((r) => (cut.after(r.sua_lan_cuoi) ? { ...r, sua_lan_cuoi: '' } : r)),
    'diem-bai': tables['diem-bai'].filter(
      (r) => activityKept(r) && cut.known(r.cham_luc) && cut.notAfter(r.cham_luc),
    ),
    'tai-lieu': resources,
    'mo-tai-lieu': tables['mo-tai-lieu'].filter(
      (r) => resourceKept(r) && cut.notAfter(r.mo_lan_dau),
    ),
    'truy-cap-ngay': tables['truy-cap-ngay'].filter((r) => {
      const day = (r.ngay ?? '').trim();
      return !day || day <= asOfDate;
    }),
  };
  for (const key of PER_STUDENT) out[key] = out[key].filter(notLate);
  return out;
}

/** File có cột `mssv` mà dòng thuộc về 1 em (nhóm xử lý riêng: dòng trống `mssv` = nhóm chưa có ai). */
const PER_STUDENT: readonly DatasetFileKey[] = [
  'ghi-danh',
  'diem-danh-buoi',
  'han-rieng',
  'luot-trac-nghiem',
  'nop-bai',
  'diem-bai',
  'mo-tai-lieu',
  'truy-cap-ngay',
];

/** `lop-hoc-phan`: học kỳ chạy lại; mốc nguồn cắt về ≤ asOf; nhật ký chưa bắt đầu → để trống. */
function sliceSection(r: DatasetRow, cut: Cutoff, termCode: string): DatasetRow {
  const logNotStarted = cut.after(r.nhat_ky_tu);
  return {
    ...r,
    hoc_ky: termCode,
    nhat_ky_tu: logNotStarted ? '' : (r.nhat_ky_tu ?? ''),
    nhat_ky_toi: logNotStarted ? '' : cut.cap(r.nhat_ky_toi),
    sao_luu_luc: cut.cap(r.sao_luu_luc),
    xuat_diem_danh_luc: cut.cap(r.xuat_diem_danh_luc),
    xuat_so_diem_luc: cut.cap(r.xuat_so_diem_luc),
  };
}

const firstFilled = (...values: (string | undefined)[]) =>
  values.find((v) => (v ?? '').trim()) ?? '';

/** So 1 ô thời điểm (ISO 8601 có múi giờ) với mốc. Ô trống / hỏng: không "sau mốc". */
class Cutoff {
  private readonly ms: number;
  private readonly iso: string;

  constructor(asOf: Date) {
    this.ms = asOf.getTime();
    this.iso = vnIso(Math.floor(this.ms / 1000));
  }

  private time(value: string | undefined): number | null {
    const text = (value ?? '').trim();
    if (!text) return null;
    const ms = Date.parse(text);
    return Number.isNaN(ms) ? null : ms;
  }

  /** Có thời điểm đọc được. */
  known(value: string | undefined): boolean {
    return this.time(value) !== null;
  }

  after(value: string | undefined): boolean {
    const t = this.time(value);
    return t !== null && t > this.ms;
  }

  notAfter(value: string | undefined): boolean {
    return !this.after(value);
  }

  /** Thời điểm sau mốc → mốc; còn lại giữ nguyên. */
  cap(value: string | undefined): string {
    return this.after(value) ? this.iso : (value ?? '');
  }
}

/** Số dòng theo file (in tóm tắt). */
export function countRows(tables: DatasetTables): Record<DatasetFileKey, number> {
  return Object.fromEntries(DATASET_FILE_KEYS.map((k) => [k, tables[k].length])) as Record<
    DatasetFileKey,
    number
  >;
}
