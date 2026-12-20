/**
 * Tên file + cột của bộ dữ liệu chuẩn (docs/rules/12, mẫu `public/templates/bo-du-lieu-chuan/`),
 * theo thứ tự nạp. Test kiểm khớp với khai báo cột của loại nhập `COURSE_DATASET`.
 */
export const DATASET_FILES = {
  'lop-hoc-phan': [
    'ma_lop_hoc_phan',
    'ma_hoc_phan',
    'ten_hoc_phan',
    'hoc_ky',
    'nguon',
    'phien_ban_bo_ghep',
    'nhat_ky_tu',
    'nhat_ky_toi',
    'sao_luu_luc',
    'xuat_diem_danh_luc',
    'xuat_so_diem_luc',
    'so_bai_ca_ky',
  ],
  'ghi-danh': ['ma_lop_hoc_phan', 'mssv', 'ghi_danh_luc'],
  nhom: ['ma_lop_hoc_phan', 'ma_nhom', 'ten_nhom', 'mssv'],
  'buoi-hoc': [
    'ma_lop_hoc_phan',
    'ma_buoi',
    'bat_dau',
    'thoi_luong_phut',
    'ma_nhom',
    'tao_luc',
    'mo_ta',
    'ma_nguon',
  ],
  'ky-hieu-diem-danh': ['ma_lop_hoc_phan', 'ky_hieu', 'mo_ta', 'trang_thai'],
  'diem-danh-buoi': ['ma_lop_hoc_phan', 'mssv', 'ma_buoi', 'ky_hieu', 'ghi_luc', 'tu_bam'],
  bai: [
    'ma_lop_hoc_phan',
    'ma_bai',
    'loai',
    'ten_bai',
    'han_nop',
    'mo_tu',
    'them_luc',
    'diem_toi_da',
    'ap_dung',
    'ma_nguon',
  ],
  'han-rieng': ['ma_lop_hoc_phan', 'ma_bai', 'han_nop', 'ma_nhom', 'mssv', 'dat_luc'],
  'luot-trac-nghiem': ['ma_lop_hoc_phan', 'mssv', 'ma_bai', 'lan_thu', 'bat_dau', 'nop_luc'],
  'nop-bai': ['ma_lop_hoc_phan', 'mssv', 'ma_bai', 'nop_lan_dau', 'sua_lan_cuoi'],
  'diem-bai': ['ma_lop_hoc_phan', 'mssv', 'ma_bai', 'diem', 'diem_toi_da', 'cham_luc'],
  'tai-lieu': ['ma_lop_hoc_phan', 'ma_tai_lieu', 'loai', 'ten', 'dang_luc', 'ap_dung', 'ma_nguon'],
  'mo-tai-lieu': ['ma_lop_hoc_phan', 'mssv', 'ma_tai_lieu', 'mo_lan_dau'],
  'truy-cap-ngay': [
    'ma_lop_hoc_phan',
    'mssv',
    'ngay',
    'thao_tac_hoc',
    'xem_trang_khoa',
    'thao_tac_diem_danh',
    'tong_su_kien',
    'hoc_dau_luc',
    'hoc_cuoi_luc',
  ],
} as const;

export type DatasetFileKey = keyof typeof DATASET_FILES;
export type DatasetRow = Record<string, string>;
export type DatasetTables = Record<DatasetFileKey, DatasetRow[]>;

export const DATASET_FILE_KEYS = Object.keys(DATASET_FILES) as DatasetFileKey[];

export function emptyTables(): DatasetTables {
  return Object.fromEntries(DATASET_FILE_KEYS.map((k) => [k, []])) as unknown as DatasetTables;
}

/** Ô CSV: bọc ngoặc kép khi có `,` `"` xuống dòng. */
const csvCell = (value: string) =>
  /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

/** 1 bảng → nội dung CSV UTF-8 có BOM, xuống dòng LF (như file mẫu). */
export function toCsv(key: DatasetFileKey, rows: readonly DatasetRow[]): string {
  const columns = DATASET_FILES[key];
  const lines = [
    columns.join(','),
    ...rows.map((r) => columns.map((c) => csvCell(r[c] ?? '')).join(',')),
  ];
  return `\uFEFF${lines.join('\n')}\n`;
}

/** Số điểm gọn: `10.00000` → `10`, `8.50` → `8.5`. */
export const formatNumber = (n: number) => String(Math.round(n * 100000) / 100000);
