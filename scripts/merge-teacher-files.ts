/**
 * Lệnh ghép 4 file của giảng viên (Phase 15, docs/rules/12):
 *
 *   npm run ghep -- <thư mục 4 file> [--ra <thư mục>] [--ma-lop-hoc-phan <mã>] [--hoc-ky <mã>]
 *                   [--cot-mssv "<nhãn cột>"] [--khong-doan-nhom]
 *                   [--sao-luu <.mbz>] [--diem-danh <file>] [--so-diem <file>] [--nhat-ky <file>]
 *
 * Ra: `<mã lớp>_<tên chuẩn>.csv` (14 file bộ dữ liệu chuẩn) + `bao-cao-kiem-tra.md`. Có mục LỖI →
 * chỉ ghi báo cáo, không ghi bộ dữ liệu. Dữ liệu thật đặt ở `du-lieu-that/` (không lên Git).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { DATASET_FILE_KEYS, toCsv } from '../src/modules/data-import/teacher-files/dataset-files';
import { mergeTeacherFiles } from '../src/modules/data-import/teacher-files/merge';
import { readTeacherFiles } from '../src/modules/data-import/teacher-files/read-files';
import { renderReport } from '../src/modules/data-import/teacher-files/report';

const USAGE =
  'Cách dùng: npm run ghep -- <thư mục 4 file> [--ra <thư mục>] [--ma-lop-hoc-phan <mã>] [--hoc-ky <mã>] [--cot-mssv "<nhãn>"] [--khong-doan-nhom] [--sao-luu f] [--diem-danh f] [--so-diem f] [--nhat-ky f]';

function args() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      ra: { type: 'string' },
      'ma-lop-hoc-phan': { type: 'string' },
      'hoc-ky': { type: 'string' },
      'cot-mssv': { type: 'string' },
      'khong-doan-nhom': { type: 'boolean' },
      'sao-luu': { type: 'string' },
      'diem-danh': { type: 'string' },
      'so-diem': { type: 'string' },
      'nhat-ky': { type: 'string' },
    },
  });
  const dir = positionals[0];
  if (!dir) throw new Error(USAGE);
  const file = (k: keyof typeof values) =>
    typeof values[k] === 'string' ? resolve(values[k]) : undefined;
  return { dir: resolve(dir), values, file };
}

async function main(): Promise<void> {
  const { dir, values, file } = args();
  const { input, paths } = await readTeacherFiles(dir, {
    backup: file('sao-luu'),
    attendance: file('diem-danh'),
    gradebook: file('so-diem'),
    logs: file('nhat-ky'),
  });
  const result = mergeTeacherFiles(input, {
    sectionCode: values['ma-lop-hoc-phan'],
    termCode: values['hoc-ky'],
    idColumn: values['cot-mssv'],
    guessGroups: !values['khong-doan-nhom'],
  });
  const out = values.ra ? resolve(values.ra) : join(dir, 'bo-du-lieu-chuan');
  await mkdir(out, { recursive: true });
  const sources = {
    'Sao lưu': relative(process.cwd(), paths.backup),
    'Điểm danh': relative(process.cwd(), paths.attendance),
    'Sổ điểm': relative(process.cwd(), paths.gradebook),
    'Nhật ký': relative(process.cwd(), paths.logs),
  };
  await writeFile(join(out, 'bao-cao-kiem-tra.md'), renderReport(result, sources), 'utf8');
  const section = result.summary.sectionCode;
  if (!result.checks.hasErrors) {
    for (const key of DATASET_FILE_KEYS) {
      await writeFile(join(out, `${section}_${key}.csv`), toCsv(key, result.tables[key]), 'utf8');
    }
  }
  const count = (level: string) => result.checks.items.filter((i) => i.level === level).length;
  process.stdout.write(
    `ghep — ${result.summary.courseName} (${section}): ${result.summary.attendanceStudents} sinh viên, ${result.summary.sessions} buổi, ${result.summary.activities} bài, ${result.summary.resources} tài liệu\n` +
      `  Kiểm tra chéo: ${count('ERROR')} lỗi, ${count('WARN')} cần xem, ${count('INFO')} thông tin → ${relative(process.cwd(), join(out, 'bao-cao-kiem-tra.md'))}\n` +
      (result.checks.hasErrors
        ? '  CÓ LỖI — chưa ghi bộ dữ liệu chuẩn. Đọc báo cáo, sửa rồi chạy lại.\n'
        : `  Đã ghi ${DATASET_FILE_KEYS.length} file vào ${relative(process.cwd(), out)} — nạp ở trang Nhập dữ liệu, loại "Bộ dữ liệu chuẩn".\n`),
  );
  if (!/du-lieu-that|tests[\\/]fixtures|nckh-sv/.test(out)) {
    process.stdout.write('  Lưu ý: dữ liệu thật chỉ đặt trong du-lieu-that/ (không lên Git).\n');
  }
  process.exitCode = result.checks.hasErrors ? 1 : 0;
}

main().catch((error: unknown) => {
  process.stderr.write(`ghep — ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
