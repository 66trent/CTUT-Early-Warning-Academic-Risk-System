/**
 * Đọc sheet đầu của file giảng viên tải từ Moodle: `.xlsx` (exceljs), `.ods` (JSZip + XML),
 * `.csv` (csv-parse, UTF-8 có / không BOM, phân cách `,` hoặc `;`). Trả ô thô: chuỗi, số, ngày
 * hoặc null — lệnh ghép tự hiểu nghĩa từng cột.
 */
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { parse as parseCsv } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { descendants, parseXml, type XmlNode } from './xml';

export type Cell = string | number | Date | null;
export type SheetRows = Cell[][];

/** Trần kích thước file bảng tính (nhật ký cả học kỳ của 1 lớp vẫn dưới mức này). */
const MAX_SHEET_BYTES = 200 * 1024 * 1024;

function excelCell(value: ExcelJS.CellValue): Cell {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number' || value instanceof Date) {
    return value;
  }
  if (typeof value === 'boolean') return value ? '1' : '0';
  if ('richText' in value) return value.richText.map((t) => t.text).join('');
  if ('result' in value) return excelCell(value.result);
  if ('text' in value) return String(value.text);
  if ('error' in value) return null;
  return null;
}

async function readXlsx(data: Buffer): Promise<SheetRows> {
  const workbook = new ExcelJS.Workbook();
  // exceljs nhận Buffer kiểu cũ của Node — ép kiểu vì khai báo kiểu của thư viện lệch Node 22.
  await workbook.xlsx.load(data as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];
  const rows: SheetRows = [];
  sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const cells: Cell[] = [];
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      cells[col - 1] = excelCell(cell.value);
    });
    rows[rowNumber - 1] = Array.from(cells, (c) => c ?? null);
  });
  return Array.from(rows, (r) => r ?? []);
}

const ODS_REPEAT_CAP = 200;

function odsCell(cell: XmlNode): Cell {
  const kind = cell.attrs['office:value-type'];
  if (kind === 'float' || kind === 'percentage' || kind === 'currency') {
    return Number(cell.attrs['office:value']);
  }
  const text = descendants(cell, 'text:p')
    .map((p) => collectText(p))
    .join('\n');
  return text === '' ? null : text;
}

function collectText(node: XmlNode): string {
  return node.text + node.children.map((c) => collectText(c)).join('');
}

async function readOds(data: Buffer): Promise<SheetRows> {
  const zip = await JSZip.loadAsync(data);
  const content = await zip.file('content.xml')?.async('string');
  if (!content) throw new Error('File .ods không có content.xml.');
  const table = descendants(parseXml(content), 'table:table')[0];
  const rows: SheetRows = [];
  for (const tr of descendants(table, 'table:table-row')) {
    const row: Cell[] = [];
    for (const tc of tr.children) {
      if (tc.name !== 'table:table-cell' && tc.name !== 'table:covered-table-cell') continue;
      const repeat = Math.min(
        Number(tc.attrs['table:number-columns-repeated'] ?? 1),
        ODS_REPEAT_CAP,
      );
      const value = odsCell(tc);
      for (let k = 0; k < repeat; k += 1) row.push(value);
    }
    while (row.length && row[row.length - 1] === null) row.pop();
    if (row.length) rows.push(row);
  }
  return rows;
}

function readCsv(data: Buffer): SheetRows {
  const text = data.toString('utf8').replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const delimiter =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const records: string[][] = parseCsv(text, {
    delimiter,
    relax_column_count: true,
    relax_quotes: true,
    skip_empty_lines: true,
  });
  return records.map((r) => r.map((v) => (v === '' ? null : v)));
}

/** Đọc file bảng tính theo đuôi `.xlsx` / `.ods` / `.csv`. */
export async function readSheet(path: string): Promise<SheetRows> {
  const data = await readFile(path);
  if (data.length > MAX_SHEET_BYTES) throw new Error(`File quá lớn: ${path}`);
  const ext = extname(path).toLowerCase();
  if (ext === '.xlsx') return readXlsx(data);
  if (ext === '.ods') return readOds(data);
  if (ext === '.csv') return readCsv(data);
  throw new Error(`Không đọc được loại file ${ext || '(không đuôi)'} — cần .xlsx, .ods hoặc .csv.`);
}

/** Ô → chuỗi đã cắt khoảng trắng (ngày → ISO). */
export function cellText(cell: Cell | undefined): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) return cell.toISOString();
  return String(cell).trim();
}
