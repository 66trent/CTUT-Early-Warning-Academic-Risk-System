/**
 * npm run moodle:hoc-ky -- [--dung] [--xuat] [--khoa=<mã>,<mã>]  |  -- --mat-khau
 *   --dung  dựng 5 lớp học phần HK2 2025–2026 trên Moodle + mô phỏng cả học kỳ (~5 phút, chạy song song)
 *   --xuat  tải 4 file / khóa như giảng viên → docs/du-lieu/HK2_2025/tep-giang-vien/<mã>/, rồi ghép
 *           (lệnh `ghep`) → docs/du-lieu/HK2_2025/bo-du-lieu/<mã>/ + báo cáo kiểm tra chéo
 *   --mat-khau  chỉ đặt lại mật khẩu giảng viên + sinh viên mô phỏng = MOODLE_DEMO_PASSWORD, không
 *           đụng khóa học (dựng khóa cũng tự đặt mật khẩu này)
 * Không cờ nào = làm cả hai. Dữ liệu mô phỏng — xem docs/du-lieu/HK2_2025/README.md.
 */
import { spawn } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const TERM = 'HK2_2025';
const CLI_DIR = `integrations/moodle/cli/${TERM}`;
const OUT = `docs/du-lieu/${TERM}`;
/** Loại xuất của ewars_hoc_ky.php → tên file như giảng viên lưu. */
const FILES = {
  backup: 'sao-luu.mbz',
  'att-full': 'diem-danh.xlsx',
  grades: 'so-diem.xlsx',
  logs: 'nhat-ky.xlsx',
} as const;

function run(command: string, args: string[], shell = false): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      shell,
      env: { ...process.env, MSYS_NO_PATHCONV: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const out: Buffer[] = [];
    let err = '';
    child.stdout.on('data', (d: Buffer) => out.push(d));
    child.stderr.on('data', (d: Buffer) => {
      err += d.toString();
    });
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0
        ? resolve(Buffer.concat(out))
        : reject(new Error(`${args.slice(-3).join(' ')} lỗi:\n${err.slice(-2000)}`)),
    );
  });
}

const moodle = (...args: string[]) =>
  run('docker', [
    ...['compose', '--profile', 'moodle', 'exec', '-T', '-u', 'www-data', 'moodle'],
    ...['php', '/var/www/ewars-cli/ewars_hoc_ky.php', `--hoc-ky=${TERM}`, ...args],
  ]);

async function build(codes: string[], all: boolean): Promise<void> {
  if (all) await moodle('--chuan-bi');
  try {
    await Promise.all(
      codes.map(async (code, i) => {
        // Lệch vài giây để 2 tiến trình không cùng tạo thư mục kho file của Moodle.
        await new Promise((resolve) => setTimeout(resolve, i * 5000));
        await moodle(`--khoa=${code}`);
        process.stdout.write(`  + ${code}: đã dựng\n`);
      }),
    );
  } finally {
    await moodle('--ket-thuc');
  }
}

async function exportCourse(code: string): Promise<void> {
  const dir = join(OUT, 'tep-giang-vien', code);
  await mkdir(dir, { recursive: true });
  for (const [kind, name] of Object.entries(FILES)) {
    await writeFile(join(dir, name), await moodle(`--khoa=${code}`, `--xuat=${kind}`));
  }
  const out = join(OUT, 'bo-du-lieu', code);
  await rm(out, { recursive: true, force: true });
  const report = await run(
    'npm',
    ['run', '-s', 'ghep', '--', dir, '--ra', out, '--hoc-ky', TERM],
    process.platform === 'win32',
  );
  process.stdout.write(report);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.includes('--mat-khau')) {
    await moodle('--mat-khau');
    process.stdout.write(
      '✔ Giảng viên và sinh viên mô phỏng dùng mật khẩu MOODLE_DEMO_PASSWORD.\n',
    );
    return;
  }
  const spec = JSON.parse(await readFile(`${CLI_DIR}/khoa-hoc.json`, 'utf8')) as {
    khoa: { ma: string }[];
  };
  const asked = argv
    .find((a) => a.startsWith('--khoa='))
    ?.slice('--khoa='.length)
    .split(',');
  const codes = spec.khoa.map((k) => k.ma).filter((c) => !asked || asked.includes(c));
  const both = !argv.includes('--dung') && !argv.includes('--xuat');
  if (both || argv.includes('--dung')) await build(codes, !asked);
  if (both || argv.includes('--xuat')) {
    await mkdir(OUT, { recursive: true });
    await writeFile(join(OUT, 'sinh-vien.csv'), await readFile(`${CLI_DIR}/sinh-vien.csv`));
    await Promise.all(codes.map(exportCourse));
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
