/**
 * `npm run moodle:setup` — nối Moodle chạy ở máy với EWARS (docs/tich-hop-moodle.md,
 * docs/huong-dan-moodle.md). Cần Moodle đang chạy: `npm run moodle:up` (http://localhost:8080).
 * Idempotent — chạy lại an toàn.
 *   1. Cấu hình web service CHỈ ĐỌC trên Moodle, ghi token vào `.env` (MOODLE_BASE_URL, MOODLE_WS_TOKEN)
 *      + khóa HMAC của plugin `local_ewars` (MOODLE_WEBHOOK_SECRET).
 *   2. Gọi thử web service bằng token.
 * `--rotate-token` thu hồi token cũ, tạo token mới. Dữ liệu 5 lớp học phần: `npm run moodle:hoc-ky`.
 */
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createMoodleClient } from '../src/modules/data-import/moodle/client';

const ENV_PATH = '.env';
const BASE_URL = process.env.MOODLE_BASE_URL || 'http://localhost:8080';
/** Moodle (trong Docker) gọi EWARS: app chạy ở máy → host.docker.internal; app Docker → http://app:3000. */
const EVENTS_BASE_URL = 'http://host.docker.internal:3000';

const args = new Set(process.argv.slice(2));

function moodlePhp(script: string, extra: string[] = [], input?: string): string {
  const result = spawnSync(
    'docker',
    [
      'compose',
      '--profile',
      'moodle',
      'exec',
      '-T',
      '-u',
      'www-data',
      'moodle',
      'php',
      `/var/www/html/ewars-cli/${script}`,
      ...extra,
    ],
    { encoding: 'utf8', input, env: { ...process.env, MSYS_NO_PATHCONV: '1' } },
  );
  if (result.status !== 0) {
    throw new Error(
      `${script} lỗi:\n${result.stderr || result.stdout}\n(Moodle đã chạy chưa? npm run moodle:up)`,
    );
  }
  return result.stdout;
}

/** Ghi/thay 1 biến trong .env (file gitignore, chỉ ở máy). */
function setEnvVar(content: string, key: string, value: string): string {
  const line = `${key}=${value}`;
  const pattern = new RegExp(`^${key}=.*$`, 'm');
  return pattern.test(content)
    ? content.replace(pattern, line)
    : `${content.replace(/\n?$/, '\n')}${line}\n`;
}

async function main(): Promise<void> {
  process.stdout.write('\n▶ 1. Web service chỉ đọc trên Moodle\n');
  // Phase 10c: khóa HMAC cho plugin local_ewars (giữ khóa cũ nếu đã có) — truyền qua STDIN.
  let env = readFileSync(ENV_PATH, 'utf8');
  const secret =
    /^MOODLE_WEBHOOK_SECRET=(\S{32,})$/m.exec(env)?.[1] ?? randomBytes(32).toString('hex');
  const eventsBase = (process.env.MOODLE_EVENTS_BASE_URL || EVENTS_BASE_URL).replace(/\/$/, '');
  const out = moodlePhp(
    'ewars_setup.php',
    [
      ...(args.has('--rotate-token') ? ['--rotate'] : []),
      `--events-url=${eventsBase}/api/integrations/moodle/events`,
    ],
    `${secret}\n`,
  );
  const token = /^TOKEN=(\S+)$/m.exec(out)?.[1];
  if (!token) throw new Error('Không đọc được token từ ewars_setup.php');
  process.stdout.write(out.replace(/^TOKEN=.*$/m, '  token: đã ghi vào .env (MOODLE_WS_TOKEN)'));
  env = setEnvVar(env, 'MOODLE_BASE_URL', BASE_URL);
  env = setEnvVar(env, 'MOODLE_WEBHOOK_SECRET', secret);
  env = setEnvVar(env, 'MOODLE_WS_TOKEN', token);
  writeFileSync(ENV_PATH, env);

  process.stdout.write('\n▶ 2. Gọi thử web service\n');
  const client = createMoodleClient({ baseUrl: BASE_URL, token });
  const info = await client.call<{
    sitename: string;
    release: string;
    username: string;
    functions: unknown[];
  }>('core_webservice_get_site_info');
  process.stdout.write(
    `  ${info.sitename} — Moodle ${info.release}, tài khoản ${info.username}, ${info.functions.length} hàm được cấp\n`,
  );
  process.stdout.write(
    `\n✔ Xong. Moodle: ${BASE_URL} (tài khoản admin, mật khẩu MOODLE_ADMIN_PASSWORD trong .env)\n`,
  );
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
