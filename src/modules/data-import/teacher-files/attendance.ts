/**
 * File điểm danh (Điểm danh → Xuất, `.xlsx`): vài dòng thông tin khóa, 1 dòng tiêu đề, mỗi sinh
 * viên 1 dòng; mỗi buổi 1 cột trạng thái dạng `P (2/2)`, thêm 1 cột ghi chú nếu giảng viên tick.
 * Cột mã định danh chỉ có khi giảng viên tick ô tương ứng lúc xuất. Hàm thuần.
 */
import { labelKey } from '../parsing/values';
import { cellText, type SheetRows } from './sheet';
import { parseSessionHeader } from './time';

/** `P (2/2)`, `A (0/2)`, `CM (2/2)` — ký hiệu + điểm. */
const STATUS_CELL = /^(\S{1,10}) \(\s*-?[\d.,]+\s*\/\s*[\d.,]+\s*\)$/;

export interface AttendanceCell {
  /** Ký hiệu; null = ô trống hoặc không phải trạng thái. */
  acronym: string | null;
  /** Ô có chữ nhưng không phải trạng thái (VD "User enrolment starts …", "←" — trước ghi danh). */
  note: string | null;
  remark: string | null;
}

export interface AttendanceRow {
  /** Ô các cột trước cột buổi, theo nhãn đã chuẩn hóa (`labelKey`). */
  identity: Record<string, string>;
  cells: AttendanceCell[];
}

export interface AttendanceExport {
  /** Nhãn gốc các cột trước cột buổi. */
  identityHeaders: string[];
  sessionHeaders: string[];
  /** Giờ bắt đầu đọc từ tiêu đề cột (null khi định dạng lạ, VD gói tiếng Việt chưa kiểm). */
  sessionStarts: (number | null)[];
  hasRemarks: boolean;
  rows: AttendanceRow[];
}

const isStatus = (text: string) => STATUS_CELL.test(text);

/** Ô "chưa điểm danh" của mod_attendance. */
const NOT_MARKED = '?';

/**
 * Dòng tiêu đề = dòng đầu tiên có ô đọc được thành giờ buổi. Không lấy "dòng ngay trên ô trạng thái đầu
 * tiên": em đứng đầu danh sách có thể chưa có điểm danh buổi nào (đăng kí muộn) → cả dòng chỉ toàn "?".
 * Tiêu đề không đọc được giờ thì lùi từ ô trạng thái đầu tiên lên, bỏ qua các dòng có "?".
 */
function findHeaderRow(rows: SheetRows): number {
  const firstStatus = rows.findIndex((r) => r.some((c) => isStatus(cellText(c))));
  const byTime = rows
    .slice(0, Math.max(firstStatus, 0))
    .findIndex((r) => r.some((c) => parseSessionHeader(cellText(c)) !== null));
  if (byTime !== -1) return byTime;
  let h = firstStatus - 1;
  while (h > 0 && (rows[h] ?? []).some((c) => cellText(c) === NOT_MARKED)) h -= 1;
  return Math.max(h, -1);
}

/**
 * Cột buổi: có ô trạng thái, hoặc tiêu đề là giờ buổi (buổi chưa em nào được điểm danh). Cột ghi chú
 * đứng ngay sau cột buổi, tiêu đề trống hoặc lặp lại tiêu đề buổi (ô gộp), không có ô trạng thái.
 */
function sessionColumns(rows: SheetRows, h: number, header: readonly string[]): number[] {
  const width = Math.max(...rows.slice(h).map((r) => r.length));
  const cols: number[] = [];
  for (let j = 0; j < width; j += 1) {
    const marked = rows.slice(h + 1).some((r) => isStatus(cellText(r[j])));
    const remark = cols.at(-1) === j - 1 && header[j] === header[j - 1];
    if (marked || (!remark && parseSessionHeader(header[j] ?? '') !== null)) cols.push(j);
  }
  return cols;
}

/** File có cột ghi chú không: cột ngay sau cột buổi đầu tiên không phải cột buổi và không có nhãn riêng. */
function remarkColumns(cols: readonly number[], header: readonly string[]): boolean {
  const next = (cols[0] ?? 0) + 1;
  return !cols.includes(next) && (!header[next] || header[next] === header[next - 1]);
}

function readCell(row: SheetRows[number], col: number, remarks: boolean): AttendanceCell {
  const text = cellText(row[col]);
  const m = STATUS_CELL.exec(text);
  return {
    acronym: m ? (m[1] ?? null) : null,
    note: !m && text ? text : null,
    remark: remarks ? cellText(row[col + 1]) || null : null,
  };
}

/** Đọc file điểm danh; không tìm thấy cột buổi nào → lỗi. */
export function parseAttendanceExport(rows: SheetRows): AttendanceExport {
  const h = findHeaderRow(rows);
  if (h === -1) {
    throw new Error('File điểm danh không có ô trạng thái dạng "P (2/2)" — kiểm lại file xuất.');
  }
  const header = (rows[h] ?? []).map((c) => cellText(c));
  const cols = sessionColumns(rows, h, header);
  const first = cols[0] ?? 0;
  const hasRemarks = remarkColumns(cols, header);
  const identityHeaders = header.slice(0, first);
  const identityKeys = identityHeaders.map((x) => labelKey(x));
  const out: AttendanceRow[] = [];
  for (const row of rows.slice(h + 1)) {
    if (!cellText(row[0]) && !cellText(row[1])) continue;
    const identity: Record<string, string> = {};
    identityKeys.forEach((k, j) => {
      if (k) identity[k] = cellText(row[j]);
    });
    out.push({ identity, cells: cols.map((c) => readCell(row, c, hasRemarks)) });
  }
  const sessionHeaders = cols.map((c) => header[c] ?? '');
  return {
    identityHeaders,
    sessionHeaders,
    sessionStarts: sessionHeaders.map((x) => parseSessionHeader(x)),
    hasRemarks,
    rows: out,
  };
}
