/**
 * Tìm và đọc 4 file của 1 khóa trong 1 thư mục: sao lưu `.mbz`, điểm danh, sổ điểm, nhật ký. Nhận
 * diện theo NỘI DUNG (giảng viên đặt tên file tùy ý); chỉ định đường dẫn từng file khi cần.
 */
import { readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { readBackupArchive } from './archive';
import { parseAttendanceExport } from './attendance';
import { parseCourseBackup } from './backup';
import { parseGradebook } from './gradebook';
import { findLogColumns, parseLogs } from './logs';
import type { MergeInput } from './merge';
import { cellText, readSheet, type SheetRows } from './sheet';

export interface TeacherFilePaths {
  backup?: string;
  attendance?: string;
  gradebook?: string;
  logs?: string;
}

type Kind = 'attendance' | 'gradebook' | 'logs';

const SHEET_EXT = new Set(['.xlsx', '.ods', '.csv']);

/** Nhận diện bảng tính theo nội dung. */
export function sheetKind(rows: SheetRows): Kind | null {
  const header = (rows[0] ?? []).map((c) => cellText(c));
  if (findLogColumns(header)) return 'logs';
  if (
    rows
      .slice(0, 30)
      .some((r) => r.some((c) => /^\S{1,10} \(\s*-?[\d.,]+\s*\/\s*[\d.,]+\s*\)$/.test(cellText(c))))
  ) {
    return 'attendance';
  }
  if (header.some((h) => /\S\s+\([^()]+\)$/.test(h))) return 'gradebook';
  return null;
}

/** Quét thư mục → đường dẫn 4 file (đường dẫn chỉ định sẵn được giữ). */
export async function locateTeacherFiles(
  dir: string,
  given: TeacherFilePaths,
): Promise<{ paths: Required<TeacherFilePaths>; sheets: Map<string, SheetRows> }> {
  const found: TeacherFilePaths = { ...given };
  const sheets = new Map<string, SheetRows>();
  const allGiven = given.backup && given.attendance && given.gradebook && given.logs;
  const names = allGiven ? [] : (await readdir(dir)).filter((n) => !n.startsWith('~$')).sort();
  for (const name of names) {
    const path = join(dir, name);
    const ext = extname(name).toLowerCase();
    if (ext === '.mbz') {
      if (given.backup) continue;
      if (found.backup)
        throw new Error('Thư mục có 2 file sao lưu .mbz — chỉ định bằng --sao-luu.');
      found.backup = path;
      continue;
    }
    if (!SHEET_EXT.has(ext) || Object.values(given).includes(path)) continue;
    const rows = await readSheet(path);
    const kind = sheetKind(rows);
    if (!kind || given[kind]) continue;
    if (found[kind])
      throw new Error(
        `Thư mục có 2 file giống ${kind}: ${found[kind]} và ${path} — chỉ định bằng tham số.`,
      );
    found[kind] = path;
    sheets.set(path, rows);
  }
  const missing = (['backup', 'attendance', 'gradebook', 'logs'] as const).filter((k) => !found[k]);
  if (missing.length) {
    const label = {
      backup: 'sao lưu .mbz',
      attendance: 'điểm danh',
      gradebook: 'sổ điểm',
      logs: 'nhật ký',
    };
    throw new Error(`Thiếu file: ${missing.map((k) => label[k]).join(', ')} trong ${dir}.`);
  }
  return { paths: found as Required<TeacherFilePaths>, sheets };
}

/** Đọc 4 file thành dữ liệu đầu vào của `mergeTeacherFiles`. */
export async function readTeacherFiles(
  dir: string,
  given: TeacherFilePaths = {},
): Promise<{ input: MergeInput; paths: Required<TeacherFilePaths> }> {
  const { paths, sheets } = await locateTeacherFiles(dir, given);
  const sheet = async (p: string) => sheets.get(p) ?? (await readSheet(p));
  const input: MergeInput = {
    backup: parseCourseBackup(await readBackupArchive(paths.backup)),
    logs: parseLogs(await sheet(paths.logs)),
    attendance: parseAttendanceExport(await sheet(paths.attendance)),
    gradebook: parseGradebook(await sheet(paths.gradebook)),
  };
  return { input, paths };
}
