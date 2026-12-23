import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse as parseCsv } from 'csv-parse/sync';
import { IMPORT_LIMITS } from '../parsing/errors';
import {
  DATASET_FILE_KEYS,
  type DatasetFileKey,
  type DatasetRow,
  type DatasetTables,
  emptyTables,
  toCsv,
} from '../teacher-files/dataset-files';
import { matchDatasetPart } from '../types/dataset/dataset.import';

const isDatasetKey = (key: string): key is DatasetFileKey =>
  (DATASET_FILE_KEYS as readonly string[]).includes(key);

const keyOfFile = (name: string): DatasetFileKey | null => {
  const key = name.toLowerCase().endsWith('.csv') ? matchDatasetPart(name)?.key : undefined;
  return key && isDatasetKey(key) ? key : null;
};

/** Thư mục không có sẵn file nào mà chứa các thư mục lớp học phần → đọc từng thư mục con (1 cấp). */
async function expandDir(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  if (entries.some((e) => e.isFile() && keyOfFile(e.name))) return [dir];
  return entries
    .filter((e) => e.isDirectory())
    .map((e) => join(dir, e.name))
    .sort();
}

/**
 * Đọc bộ dữ liệu chuẩn từ 1 hoặc nhiều thư mục (mỗi lớp học phần 1 thư mục ra của `npm run ghep`, hoặc
 * thư mục cha chứa các thư mục đó):
 * mọi file `.csv` có tên chuẩn (docs/rules/12), gộp dòng của mọi lớp học phần theo tên chuẩn. File
 * khác (báo cáo kiểm tra chéo, …) bỏ qua. Trả cả danh sách file đã đọc để in ra.
 */
export async function readDatasetFolders(
  dirs: readonly string[],
): Promise<{ tables: DatasetTables; files: string[] }> {
  const tables = emptyTables();
  const files: string[] = [];
  for (const dir of (await Promise.all(dirs.map(expandDir))).flat()) {
    for (const name of (await readdir(dir)).sort()) {
      const key = keyOfFile(name);
      if (!key) continue;
      tables[key].push(...parseDatasetCsv(await readFile(join(dir, name), 'utf8')));
      files.push(join(dir, name));
    }
  }
  if (files.length === 0) {
    throw new Error(
      `Không thấy file bộ dữ liệu chuẩn nào (VD buoi-hoc.csv) trong: ${dirs.join(', ')}`,
    );
  }
  if (tables['lop-hoc-phan'].length === 0) {
    throw new Error('Bộ dữ liệu chuẩn thiếu lop-hoc-phan.csv (bắt buộc có).');
  }
  return { tables, files };
}

/** CSV UTF-8 (có / không BOM) → dòng theo tên cột; ô luôn là chuỗi. */
export function parseDatasetCsv(text: string): DatasetRow[] {
  return parseCsv<DatasetRow>(text, {
    bom: true,
    columns: (header: string[]) => header.map((h) => h.trim()),
    skip_empty_lines: true,
    relax_column_count: true,
  });
}

export interface ReplayBatchFiles {
  /** Lớp học phần trong lô (in ra). */
  sections: string[];
  files: { fileName: string; data: Buffer }[];
  rows: number;
}

/**
 * Chia bộ dữ liệu (đã cắt) thành lô nạp: thường 1 lô gồm 14 file (dòng mọi lớp học phần gộp theo
 * tên chuẩn); quá trần dòng / lô thì gom lớp học phần theo lượt vào nhiều lô, tên file có tiền tố mã
 * lớp học phần khi lô có 1 lớp. Thứ tự ổn định để so được với lô tuần trước.
 */
export function packReplayBatches(
  tables: DatasetTables,
  maxRows: number = IMPORT_LIMITS.maxDataRows,
): ReplayBatchFiles[] {
  const sectionOf = (r: DatasetRow) => (r.ma_lop_hoc_phan ?? '').trim().toUpperCase();
  const sections = [...new Set(tables['lop-hoc-phan'].map(sectionOf))].sort();
  const rowsOf = (keep: (s: string) => boolean) =>
    DATASET_FILE_KEYS.reduce((n, k) => n + tables[k].filter((r) => keep(sectionOf(r))).length, 0);
  const total = rowsOf(() => true);
  const groups: string[][] = [];
  if (total <= maxRows) groups.push(sections);
  else {
    let current: string[] = [];
    let count = 0;
    for (const s of sections) {
      const n = rowsOf((x) => x === s);
      if (current.length > 0 && count + n > maxRows) {
        groups.push(current);
        current = [];
        count = 0;
      }
      current.push(s);
      count += n;
    }
    if (current.length > 0) groups.push(current);
  }
  return groups.map((group) => {
    const inGroup = new Set(group);
    // Lô có đúng 1 lớp học phần và bộ dữ liệu có nhiều lớp → tiền tố mã lớp cho dễ nhận.
    const prefix = group.length === 1 && sections.length > 1 ? `${group[0]}_` : '';
    const files = DATASET_FILE_KEYS.map((key) => ({
      fileName: `${prefix}${key}.csv`,
      data: Buffer.from(
        toCsv(
          key,
          tables[key].filter(
            (r) => inGroup.has(sectionOf(r)) || (group === sections && !sectionOf(r)),
          ),
        ),
        'utf8',
      ),
    }));
    return { sections: group, files, rows: rowsOf((s) => inGroup.has(s)) };
  });
}
