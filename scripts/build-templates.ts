/**
 * Sinh file mẫu Excel `.xlsx` từ các file mẫu CSV trong `public/templates/` (npm run templates:build).
 * Excel mở `.xlsx` luôn đúng tiếng Việt, tránh lỗi mất dấu hay gặp khi người dùng mở / lưu lại
 * CSV bằng Excel (docs/rules/12).
 */
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const DIR = 'public/templates';
/** Cột mã/văn bản — giữ dạng chữ để Excel không tự đổi (VD bỏ số 0 đầu). */
const TEXT_COLUMNS = new Set(['mssv', 'ho_ten', 'email', 'ma_lop_sinh_hoat', 'trang_thai_hoc_vu']);

function cellValue(column: string, text: string): ExcelJS.CellValue {
  if (text === '') return null;
  if (TEXT_COLUMNS.has(column)) return text;
  const number = Number(text);
  return Number.isFinite(number) ? number : text;
}

async function buildTemplate(csvFile: string): Promise<string> {
  const lines = readFileSync(path.join(DIR, csvFile), 'utf8')
    .replace(/^﻿/, '')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(','));
  const [header = [], ...rows] = lines;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Du lieu', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = header.map((name) => ({
    header: name,
    key: name,
    width: Math.max(12, name.length + 4),
    style: TEXT_COLUMNS.has(name) ? { numFmt: '@' } : {},
  }));
  sheet.getRow(1).font = { bold: true };
  for (const row of rows) {
    sheet.addRow(header.map((name, i) => cellValue(name, row[i] ?? '')));
  }
  const target = csvFile.replace(/\.csv$/, '.xlsx');
  await workbook.xlsx.writeFile(path.join(DIR, target));
  return target;
}

/** Bộ dữ liệu chuẩn (docs/rules/12): 14 file CSV do lệnh ghép sinh — chỉ gói `.zip`, không có `.xlsx`. */
const DATASET_DIR = 'bo-du-lieu-chuan';
/** Ngày cố định trong gói để chạy lại lệnh không đổi file `.zip` khi CSV không đổi. */
const ZIP_DATE = new Date('2026-12-20T00:00:00Z');

async function buildDatasetZip(): Promise<string> {
  const zip = new JSZip();
  const dir = path.join(DIR, DATASET_DIR);
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.csv'))
    .sort()) {
    zip.file(`${DATASET_DIR}/${file}`, readFileSync(path.join(dir, file)), { date: ZIP_DATE });
  }
  const target = `${DATASET_DIR}.zip`;
  const data = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  writeFileSync(path.join(DIR, target), data);
  return target;
}

async function main() {
  const csvFiles = readdirSync(DIR).filter((f) => f.endsWith('.csv'));
  for (const file of csvFiles) {
    process.stdout.write(`templates:build — ${await buildTemplate(file)}\n`);
  }
  process.stdout.write(`templates:build — ${await buildDatasetZip()}\n`);
}

void main();
