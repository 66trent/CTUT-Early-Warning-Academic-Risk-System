/**
 * npm run demo:reset -- --yes — đưa DB về trạng thái chuẩn trước buổi trình bày:
 *   sao lưu (npm run backup) → XÓA toàn bộ dữ liệu (schema public + auth) → db:init →
 *   migration:run → seed → seed:demo → nhập danh sách sinh viên + 5 lớp học phần của
 *   docs/du-lieu/HK2_2025 qua quy trình nhập thật (worker xử lý).
 * Chỉ khi DEMO_MODE=true; bắt buộc `--yes`. Cần container postgres, redis, minio, worker đang chạy.
 * `--evaluate`: chạy luôn 4 mốc của KET_QUA_MONG_DOI.md (hết tuần 6, 10, 15 và chốt học kỳ 17/05) —
 *   dùng để tập dượt / chụp ảnh. `--evaluate=N` (1–4): chỉ N mốc đầu (3 = học kỳ chưa chốt).
 * `--no-data`: dừng sau seed:demo (khoa, lớp, Cố vấn học tập, học kỳ) — người trình bày tự nhập
 *   trên giao diện.
 * Sau khi chạy: đăng nhập lại (mọi phiên cũ bị xóa).
 */
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { Client } from 'pg';
import { closeDataSource, getDataSource } from '../src/db/data-source';
import { EvaluationRun } from '../src/db/entities/evaluation-run.entity';
import { EvaluationRunStatus, EvaluationTrigger } from '../src/db/enums';
import { SEED_ADMIN_USER_ID } from '../src/db/seeds/base-seed';
import { DEMO_CURRENT_TERM_ID } from '../src/db/seeds/demo-seed';
import { vnEndOfDay } from '../src/lib/dates';
import { getEnv } from '../src/lib/env';
import { requestEvaluation } from '../src/modules/rule-engine/services/evaluation-run.service';

/** Các mốc của docs/du-lieu/HK2_2025/KET_QUA_MONG_DOI.md (mốc cuối = chốt học kỳ). */
const OFFICIAL_RUNS = [
  ['2026-02-15', EvaluationTrigger.MANUAL],
  ['2026-03-15', EvaluationTrigger.MANUAL],
  ['2026-04-19', EvaluationTrigger.MANUAL],
  ['2026-05-17', EvaluationTrigger.TERM_CLOSING],
] as const;

/** Đưa lần chạy vào hàng đợi rồi chờ worker chạy xong (tối đa 2 phút). */
async function runOfficial(count: number): Promise<void> {
  const repo = (await getDataSource()).getRepository(EvaluationRun);
  for (const [asOf, trigger] of OFFICIAL_RUNS.slice(0, count)) {
    const runId = await requestEvaluation({
      termId: DEMO_CURRENT_TERM_ID,
      courseId: null,
      trigger,
      asOf: vnEndOfDay(asOf),
      actorId: SEED_ADMIN_USER_ID,
      importBatchId: null,
    });
    if (!runId) throw new Error(`Không tạo được lần chạy mốc ${asOf}.`);
    for (let i = 0; i < 240; i += 1) {
      const run = await repo.findOneByOrFail({ id: runId });
      if (run.status === EvaluationRunStatus.COMPLETED) {
        process.stdout.write(`  Mốc ${asOf}: xong, ${run.alertsCreated} cảnh báo mới\n`);
        break;
      }
      if (run.status === EvaluationRunStatus.FAILED) throw new Error(`Mốc ${asOf}: lần chạy lỗi`);
      if (i === 239) throw new Error(`Mốc ${asOf}: worker chưa chạy xong sau 2 phút`);
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  await closeDataSource();
}

function step(title: string, script: string, args: string[] = []): void {
  process.stdout.write(`\n▶ ${title}\n`);
  const result = spawnSync('npm', ['run', '-s', script, ...(args.length ? ['--', ...args] : [])], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) throw new Error(`Bước "${title}" lỗi (npm run ${script}).`);
}

async function wipe(): Promise<void> {
  process.stdout.write('\n▶ Xóa toàn bộ dữ liệu (schema public + auth)\n');
  const client = new Client({ connectionString: getEnv().DATABASE_URL });
  await client.connect();
  try {
    await client.query('DROP SCHEMA IF EXISTS auth CASCADE');
    await client.query('DROP SCHEMA IF EXISTS public CASCADE');
    await client.query('CREATE SCHEMA public');
  } finally {
    await client.end();
  }
}

async function main(): Promise<void> {
  if (!getEnv().DEMO_MODE) throw new Error('demo:reset chỉ chạy khi DEMO_MODE=true.');
  if (!process.argv.includes('--yes')) {
    throw new Error(
      'demo:reset XÓA TOÀN BỘ dữ liệu rồi nhập lại bộ dữ liệu HK2_2025. Chạy lại với --yes nếu chắc chắn:\n  npm run demo:reset -- --yes',
    );
  }
  step('Sao lưu trước khi xóa', 'backup');
  await wipe();
  step('Tạo schema auth + bảng Better Auth', 'db:init');
  step('Chạy migration', 'migration:run');
  step('Dữ liệu nền (khoa, Admin, 14 luật)', 'seed');
  step('Dữ liệu nền (5 lớp Khoa CNTT, Cố vấn học tập, học kỳ HK2_2025)', 'seed:demo');
  if (process.argv.includes('--no-data')) {
    process.stdout.write(
      '\n✔ Xong (chưa có sinh viên, chưa nạp dữ liệu). Đăng nhập Admin → Nhập dữ liệu: docs/du-lieu/HK2_2025/sinh-vien.csv, rồi 14 file của từng lớp học phần ở docs/du-lieu/HK2_2025/bo-du-lieu/.\n',
    );
    return;
  }
  step('Nhập danh sách sinh viên + 5 lớp học phần qua worker', 'demo:load');
  const evaluate = process.argv.find((a) => a.startsWith('--evaluate'));
  if (evaluate) {
    // `--evaluate=N`: N mốc đầu; `--evaluate` không số = cả 4.
    const asked = Number(evaluate.split('=')[1]);
    const count = asked >= 1 && asked <= OFFICIAL_RUNS.length ? asked : OFFICIAL_RUNS.length;
    process.stdout.write(`\n▶ Chạy đánh giá ${count} mốc chính thức\n`);
    await runOfficial(count);
  }
  process.stdout.write(
    '\n✔ Xong. Đăng nhập lại; mở Admin → Chạy đánh giá để chạy các mốc trong docs/du-lieu/HK2_2025/KET_QUA_MONG_DOI.md.\n',
  );
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`\n✖ ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  })
  // Kết nối Redis của hàng đợi (khi --evaluate) giữ tiến trình sống — thoát tường minh.
  .finally(() => process.exit());
