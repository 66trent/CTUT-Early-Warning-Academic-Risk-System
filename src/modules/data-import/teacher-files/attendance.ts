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

function findHeaderRow(rows: SheetRows): number {
  for (let i = 0; i + 1 < rows.length; i += 1) {
    if ((rows[i + 1] ?? []).some((c) => isStatus(cellText(c)))) return i;
  }
  return -1;
}

function sessionColumns(rows: SheetRows, header: number): number[] {
  const width = Math.max(...rows.slice(header).map((r) => r.length));
  const cols: number[] = [];
  for (let j = 0; j < width; j += 1) {
    if (rows.slice(header + 1).some((r) => isStatus(cellText(r[j])))) cols.push(j);
  }
  return cols;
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
  const cols = sessionColumns(rows, h);
  const first = cols[0] ?? 0;
  const hasRemarks = cols.length > 1 ? (cols[1] ?? 0) - first === 2 : !header[first + 1];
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
