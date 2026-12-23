/**
 * Lệnh chạy lại theo tuần học cho NCKH (Phase 16, docs/rules/09, 11, 12):
 *
 *   npm run chay-lai -- [<thư mục bộ dữ liệu> …] --hoc-ky CL2_2026 (--tuan <k> | --tuan-ke-tiep | --lam-lai)
 *                       [--tao --bat-dau YYYY-MM-DD --ket-thuc YYYY-MM-DD]
 *                       [--ky-hieu "<mã lớp>:<ký hiệu>=<P|L|E|A>" …] [--co]
 *
 * - Thư mục: ra của `npm run ghep` (1 hoặc nhiều lớp học phần); bỏ trống → dùng thư mục đã lưu ở học kỳ.
 * - Tuần k: nạp mọi dữ liệu tới hết tuần k (cộng dồn) → đánh giá với mốc = 23:59:59 ngày cuối tuần k.
 *   Nhảy tuần → chạy bù lần lượt; lùi tuần → phải `--lam-lai`.
 * - Không ghi tuần / làm lại → chỉ in trạng thái học kỳ chạy lại.
 * Thư chỉ ra MailHog cục bộ (lệnh từ chối chạy nếu SMTP khác). Không cần worker để nạp + đánh giá;
 * worker chỉ cần nếu muốn xem thư trong MailHog.
 */
import 'dotenv/config';
import { relative, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { closeDataSource, getDataSource } from '../src/db/data-source';
import { formatVnDate, formatVnDateTime } from '../src/lib/dates';
import { getEnv } from '../src/lib/env';
import { isLocalMailCatcher } from '../src/lib/mail-safety';
import { readDatasetFolders } from '../src/modules/data-import/replay/dataset-folder';
import { parseStatusMapOverride } from '../src/modules/data-import/replay/status-map';
import { replayWeek, weeksToRun } from '../src/modules/data-import/replay/weeks';
import {
  countReplayData,
  resetReplayTerm,
} from '../src/modules/data-import/services/replay-reset.service';
import {
  createReplayTerm,
  getReplayTerm,
  replayErrorMessage,
  type ReplayWeekResult,
  runReplayWeek,
  setReplayDatasetRef,
} from '../src/modules/data-import/services/replay.service';

const USAGE =
  'Cách dùng: npm run chay-lai -- [<thư mục bộ dữ liệu> …] --hoc-ky CL2_2026 (--tuan <k> | --tuan-ke-tiep | --lam-lai) [--tao --bat-dau YYYY-MM-DD --ket-thuc YYYY-MM-DD] [--ky-hieu "<mã lớp>:<ký hiệu>=<P|L|E|A>"] [--co]';
const SEVERITY_VI: Record<string, string> = {
  CRITICAL: 'Rất cao',
  HIGH: 'Cao',
  MEDIUM: 'Trung bình',
  LOW: 'Thấp',
};
const out = (line = '') => process.stdout.write(`${line}\n`);

function args() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'hoc-ky': { type: 'string' },
      tuan: { type: 'string' },
      'tuan-ke-tiep': { type: 'boolean' },
      'lam-lai': { type: 'boolean' },
      tao: { type: 'boolean' },
      'bat-dau': { type: 'string' },
      'ket-thuc': { type: 'string' },
      'ky-hieu': { type: 'string', multiple: true },
      co: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    out(USAGE);
    process.exit(0);
  }
  const termId = values['hoc-ky']?.trim().toUpperCase();
  if (!termId) throw new Error(USAGE);
  if (values.tuan !== undefined && values['tuan-ke-tiep']) {
    throw new Error('Chỉ dùng 1 trong --tuan và --tuan-ke-tiep.');
  }
  return { termId, values, dirs: positionals.map((d) => resolve(d)) };
}

/** Lớp chặn 1 (docs/rules/11): thư của học kỳ chạy lại chỉ ra MailHog cục bộ. */
function assertMailHog(): void {
  const env = getEnv();
  if (!isLocalMailCatcher(env.SMTP_HOST, env.SMTP_PORT)) {
    throw new Error(
      `SMTP đang là ${env.SMTP_HOST}:${env.SMTP_PORT} — lệnh chạy lại chỉ chạy khi SMTP là MailHog cục bộ (localhost / 127.0.0.1 / mailhog, cổng 1025) để không gửi thư thật cho Cố vấn học tập.`,
    );
  }
}

/** 1 lệnh / học kỳ chạy lại tại 1 thời điểm (khóa PostgreSQL, tự nhả khi tiến trình thoát). */
async function lockTerm(termId: string): Promise<void> {
  const runner = (await getDataSource()).createQueryRunner();
  await runner.connect();
  const rows = (await runner.query('SELECT pg_try_advisory_lock(hashtext($1)) AS locked', [
    `replay:${termId}`,
  ])) as { locked: boolean }[];
  if (!rows[0]?.locked) throw new Error(`Đang có lệnh chạy lại khác cho học kỳ ${termId}.`);
}

async function confirmReset(termId: string, yes: boolean): Promise<boolean> {
  const counts = await countReplayData(termId);
  const lines = Object.entries(counts).map(([table, n]) => `  ${table}: ${n}`);
  out(`Làm lại từ đầu ${termId} sẽ XÓA (không hoàn tác được):`);
  out(lines.length > 0 ? lines.join('\n') : '  (chưa có dữ liệu)');
  out('Nên sao lưu trước: npm run backup');
  if (yes) return true;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`Gõ lại mã học kỳ (${termId}) để xác nhận: `);
  rl.close();
  return answer.trim().toUpperCase() === termId;
}

function datasetDirs(given: string[], stored: string | null): string[] {
  if (given.length > 0) return given;
  const dirs = (stored ?? '').split(';').filter(Boolean);
  if (dirs.length === 0) {
    throw new Error('Chưa có thư mục bộ dữ liệu — ghi thư mục (ra của npm run ghep) ở lệnh.');
  }
  return dirs.map((d) => resolve(d));
}

function printWeek(r: ReplayWeekResult, total: number): void {
  const s = r.summary;
  out(`\n── Tuần ${r.week}/${total} · dữ liệu tới ${formatVnDateTime(r.asOf)} ──`);
  for (const b of r.batches) {
    const where = b.sections.join(', ');
    out(
      b.unchanged
        ? `  Nạp: ${where} — không đổi so với lần nạp trước, bỏ qua`
        : `  Nạp: ${where} — ${b.rows} dòng (mới ${b.inserted}, cập nhật ${b.updated}, lỗi ${b.errorRows})`,
    );
    for (const m of b.statusMaps) {
      out(
        `    Ký hiệu ${m.sectionCode} "${m.acronym}" → ${m.mark} (${m.source === 'flag' ? 'cờ --ky-hieu' : 'tự đoán'})`,
      );
    }
  }
  const rows = Object.entries(r.rowsByFile)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${k} ${n}`)
    .join(' · ');
  out(`  Dòng tới tuần này: ${rows || '(trống)'}`);
  out(
    `  Đánh giá ${s.totalStudents} sinh viên · chưa đủ dữ liệu ${s.insufficient} · em mới có dấu hiệu tuần này ${s.newlyFlagged} · cảnh báo tạo ${s.alertsCreated}, cập nhật ${s.alertsUpdated}`,
  );
  const open = Object.entries(SEVERITY_VI)
    .map(([k, label]) => `${label} ${s.openBySeverity[k] ?? 0}`)
    .join(' · ');
  out(`  Cảnh báo đang mở: ${open}`);
  const rules = Object.entries(s.studentsByRule).map(([code, n]) => `${code} ${n}`);
  out(`  Dấu hiệu theo luật (số em): ${rules.join(' · ') || 'không có'}`);
  const warnings = Object.entries(s.warningsByCode).map(([code, n]) => `${code} ${n}`);
  if (warnings.length > 0) out(`  Cảnh báo dữ liệu: ${warnings.join(' · ')}`);
}

async function main(): Promise<void> {
  const { termId, values, dirs: given } = args();
  getEnv();
  if (values.tao) {
    if (!values['bat-dau'] || !values['ket-thuc'])
      throw new Error('--tao cần --bat-dau và --ket-thuc.');
    const created = await createReplayTerm({
      termId,
      startDate: values['bat-dau'],
      endDate: values['ket-thuc'],
    });
    out(`Đã tạo ${created.termName} (${termId}).`);
  }
  await lockTerm(termId);
  let { term, weekCount } = await getReplayTerm(termId);
  out(
    `${term.termName} · ${formatVnDate(term.startDate)} → ${formatVnDate(term.endDate)} · ${weekCount} tuần · đã chạy tới tuần ${term.replayWeek ?? '—'}`,
  );
  if (term.startDate.getUTCDay() !== 0 /* 00:00 thứ Hai VN = 17:00 Chủ nhật UTC */) {
    out('  Lưu ý: ngày bắt đầu học kỳ không phải thứ Hai — tuần học tính từ ngày bắt đầu.');
  }
  if (values['lam-lai']) {
    if (!(await confirmReset(termId, values.co === true))) return void out('Đã hủy.');
    const deleted = await resetReplayTerm(termId);
    out(`Đã làm lại từ đầu: xóa ${Object.values(deleted).reduce((a, b) => a + b, 0)} dòng.`);
    ({ term, weekCount } = await getReplayTerm(termId));
  }
  if (values.tuan === undefined && !values['tuan-ke-tiep']) return;

  assertMailHog();
  const target = values['tuan-ke-tiep'] ? (term.replayWeek ?? 0) + 1 : Number(values.tuan);
  const plan = weeksToRun(term.replayWeek, target, weekCount);
  if (!plan.ok) throw new Error(plan.message);
  const dirs = datasetDirs(given, term.replayDatasetRef);
  const { tables, files } = await readDatasetFolders(dirs);
  if (given.length > 0) {
    await setReplayDatasetRef(termId, dirs.map((d) => relative(process.cwd(), d) || '.').join(';'));
  }
  out(
    `Bộ dữ liệu: ${files.length} file ở ${dirs.map((d) => relative(process.cwd(), d) || '.').join(', ')}`,
  );
  const overrides = (values['ky-hieu'] ?? []).map(parseStatusMapOverride);
  for (const week of plan.weeks) {
    out(`Đang chạy tuần ${week} (tới ${formatVnDate(replayWeek(term.startDate, week).asOf)})…`);
    printWeek(await runReplayWeek({ termId, week, tables, overrides }), weekCount);
  }
  out('\nXong. Cố vấn học tập xem ở trang Cảnh báo, chọn học kỳ chạy lại ở ô chọn học kỳ.');
}

main()
  .catch((error: unknown) => {
    const message =
      replayErrorMessage(error) ?? (error instanceof Error ? error.message : String(error));
    process.stderr.write(`chay-lai: ${message}\n`);
    // Lỗi lạ (không phải lỗi nghiệp vụ): DEBUG=1 để xem chi tiết.
    if (process.env.DEBUG && error instanceof Error && error.stack) {
      process.stderr.write(`${error.stack}\n`);
    }
    process.exitCode = 1;
  })
  .finally(() => void closeDataSource().then(() => process.exit()));
