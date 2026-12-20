import JSZip from 'jszip';
import { createReadStream, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildHeaderMap } from '@/modules/data-import/parsing/headers';
import { openRowSource } from '@/modules/data-import/parsing/row-reader';
import { type ParsedRow, isDatasetDefinition } from '@/modules/data-import/types/definition';
import {
  DATASET_PARTS,
  matchDatasetPart,
} from '@/modules/data-import/types/dataset/dataset.import';
import { allImportTypes, getImportDefinition } from '@/modules/data-import/types/registry';

type ParseRow = (
  record: Readonly<Record<string, string>>,
  options: { decimalComma: boolean },
) => ParsedRow<unknown>;

/** Đọc file mẫu và chuẩn hóa từng dòng bằng đúng hàm đọc dòng của loại nhập. */
async function parseFile(parseRow: ParseRow, file: string, required: readonly string[] = []) {
  const kind = file.endsWith('.xlsx') ? 'xlsx' : 'csv';
  const source = await openRowSource(kind, createReadStream(`public${file}`));
  const map = buildHeaderMap(source.headers);
  for (const column of required) expect(map.index.has(column), `${file}: ${column}`).toBe(true);
  const values: unknown[] = [];
  for await (const row of source.rows) {
    const record = Object.fromEntries(
      [...map.index].map(([name, i]) => [name, row.values[i] ?? '']),
    );
    const parsed = parseRow(record, { decimalComma: source.decimalComma });
    expect(parsed, `${file} dòng ${row.rowNumber}`).toMatchObject({ ok: true });
    if (parsed.ok) values.push(parsed.value);
  }
  return values;
}

// Cả loại đã ngừng tự tải lên: file mẫu vẫn nằm trong repo tới khi xóa hẳn (sau Phase 18).
const simpleTypes = allImportTypes().filter((t) => t.templatePath.endsWith('.csv'));

describe('File mẫu tải về — CSV (có BOM) và Excel cho cùng kết quả', () => {
  it.each(simpleTypes.map((t) => [t.dataType, t.templatePath]))(
    '%s: mọi dòng hợp lệ, .xlsx khớp .csv (ngày không bị đổi kiểu Mỹ)',
    async (dataType, csvPath) => {
      const def = getImportDefinition(dataType);
      if (!def || isDatasetDefinition(def)) throw new Error(dataType);
      const parseRow: ParseRow = (record, options) => def.parseRow(record, options);
      const fromCsv = await parseFile(parseRow, csvPath);
      const fromXlsx = await parseFile(parseRow, csvPath.replace(/\.csv$/, '.xlsx'));
      expect(fromCsv.length).toBeGreaterThan(0);
      expect(fromXlsx).toEqual(fromCsv);
    },
  );
});

describe('Mẫu bộ dữ liệu chuẩn (COURSE_DATASET)', () => {
  const dir = 'public/templates/bo-du-lieu-chuan';

  it('đủ 14 file, mỗi file đúng 1 loại file chuẩn', () => {
    const files = readdirSync(dir).filter((f) => f.endsWith('.csv'));
    expect(files.map((f) => matchDatasetPart(f)?.key).sort()).toEqual(
      DATASET_PARTS.map((p) => p.key).sort(),
    );
  });

  it.each(DATASET_PARTS.map((p) => [p.key, p] as const))(
    '%s.csv: có mọi cột bắt buộc, mọi dòng hợp lệ',
    async (key, part) => {
      const values = await parseFile(
        (record, options) => part.parseRow(record, options),
        `/templates/bo-du-lieu-chuan/${key}.csv`,
        part.requiredColumns,
      );
      expect(values.length).toBeGreaterThan(0);
    },
  );

  it('gói .zip chứa đúng 14 file CSV, nội dung khớp thư mục mẫu (chạy lại npm run templates:build)', async () => {
    const zip = await JSZip.loadAsync(readFileSync('public/templates/bo-du-lieu-chuan.zip'));
    const entries = Object.values(zip.files).filter((f) => !f.dir);
    expect(entries).toHaveLength(14);
    for (const entry of entries) {
      const name = entry.name.replace('bo-du-lieu-chuan/', '');
      expect(Buffer.from(await entry.async('uint8array')), name).toEqual(
        readFileSync(`${dir}/${name}`),
      );
    }
  });

  it('nhận diện tên file: tiền tố mã lớp học phần, tên dài nhất thắng', () => {
    expect(matchDatasetPart('010100240802_buoi-hoc.csv')?.key).toBe('buoi-hoc');
    expect(matchDatasetPart('nop-bai.csv')?.key).toBe('nop-bai');
    expect(matchDatasetPart('diem-bai.csv')?.key).toBe('diem-bai');
    expect(matchDatasetPart('Bai.CSV')?.key).toBe('bai');
    expect(matchDatasetPart('mo-tai-lieu.csv')?.key).toBe('mo-tai-lieu');
    expect(matchDatasetPart('tst-ky-hieu-diem-danh.csv')?.key).toBe('ky-hieu-diem-danh');
    expect(matchDatasetPart('diem-danh.csv')).toBeNull();
  });
});
