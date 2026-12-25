/**
 * Sổ điểm (Điểm → Xuất → Excel / OpenDocument / CSV): dòng 1 tiêu đề, mỗi sinh viên 1 dòng. Cột
 * điểm dạng `<Loại>: <Tên> (<Kiểu hiển thị>)` theo đúng thứ tự cột điểm của khóa — lệnh ghép ghép
 * cột với cột điểm trong sao lưu theo thứ tự (2 bài trùng tên vẫn ghép đúng). Hàm thuần.
 */
import { labelKey } from '../parsing/values';
import { cellText, type SheetRows } from './sheet';

export interface GradebookColumn {
  index: number;
  header: string;
  /** Tên cột điểm (bỏ `Loại:` và `(Kiểu)`). */
  itemName: string;
  display: string;
}

export interface GradebookRow {
  identity: Record<string, string>;
  /** Ô điểm theo vị trí cột gốc. */
  values: (number | null)[];
}

export interface GradebookExport {
  identityHeaders: string[];
  /** Cột điểm của kiểu hiển thị đầu tiên (VD `Real`). */
  columns: GradebookColumn[];
  /** Lúc tải sổ điểm (cột "Last downloaded from this course", giây Unix). */
  downloadedAt: number | null;
  rows: GradebookRow[];
}

/** Gói tiếng Việt của Moodle 4.1 viết `Bài tập:Tên bài` (không cách sau dấu hai chấm); tiếng Anh có cách. */
const ITEM_HEADER = /^(?:(.+?):\s*)?(.+?)\s+\(([^()]+)\)$/;

/** Ô điểm: số, `8,5`, `8.5`; `-` / trống / chữ → null (chưa có điểm). */
export function parseGradeValue(cell: unknown): number | null {
  if (typeof cell === 'number') return Number.isFinite(cell) ? cell : null;
  const text = (typeof cell === 'string' ? cell : '').trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
}

const isEpoch = (text: string) => /^1\d{9}$/.test(text);

function itemColumns(header: readonly string[]): GradebookColumn[] {
  const all = header.flatMap((h, index) => {
    const m = ITEM_HEADER.exec(h);
    return m ? [{ index, header: h, itemName: (m[2] ?? '').trim(), display: m[3] ?? '' }] : [];
  });
  const display = all[0]?.display;
  return all.filter((c) => c.display === display);
}

/** Đọc sổ điểm. */
export function parseGradebook(rows: SheetRows): GradebookExport {
  const header = (rows[0] ?? []).map((c) => cellText(c));
  const columns = itemColumns(header);
  if (columns.length === 0) {
    throw new Error('Sổ điểm không có cột điểm dạng "Tên bài (Real)" — kiểm lại file xuất.');
  }
  const firstItem = columns[0]?.index ?? 0;
  const identityHeaders = header.slice(0, firstItem);
  const keys = identityHeaders.map((x) => labelKey(x));
  const data = rows.slice(1).filter((r) => r.some((c) => cellText(c)));
  const epochCol = header.findIndex(
    (_, j) => j >= firstItem && data.length > 0 && data.every((r) => isEpoch(cellText(r[j]))),
  );
  const out = data.map((r) => {
    const identity: Record<string, string> = {};
    keys.forEach((k, j) => {
      if (k) identity[k] = cellText(r[j]);
    });
    return { identity, values: header.map((_, j) => parseGradeValue(r[j])) };
  });
  const downloaded = epochCol === -1 ? null : Number(cellText(data[0]?.[epochCol]));
  return { identityHeaders, columns, downloadedAt: downloaded, rows: out };
}
