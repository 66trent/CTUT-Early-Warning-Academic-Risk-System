// Tạo file .env cho máy mới (`npm run env:init`): chép .env.example, điền mật khẩu ngẫu nhiên.
// Không ghi đè .env đã có — đổi mật khẩu PostgreSQL sau khi đã tạo DB sẽ làm hỏng kết nối.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const rootFile = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const random = (bytes) => randomBytes(bytes).toString('hex');

if (existsSync(rootFile('.env'))) {
  process.stdout.write('Đã có file .env — giữ nguyên, không thay đổi gì.\n');
  process.exit(0);
}

const postgresPassword = random(12);
const values = {
  POSTGRES_PASSWORD: postgresPassword,
  AUTH_SECRET: random(32),
  ADMIN_SEED_PASSWORD: random(6),
  DEMO_ADVISOR_PASSWORD: random(6),
  MINIO_ACCESS_KEY: 'ewars-minio',
  MINIO_SECRET_KEY: random(12),
  MOODLE_DB_PASSWORD: random(12),
  // Moodle đòi mật khẩu có chữ hoa, chữ thường, số và ký tự đặc biệt.
  MOODLE_ADMIN_PASSWORD: `Ew-${random(6)}A1`,
  MOODLE_DEMO_PASSWORD: `Ew-${random(6)}A1`,
};

let content = readFileSync(rootFile('.env.example'), 'utf8').replace(
  '<POSTGRES_PASSWORD>',
  postgresPassword,
);
for (const [key, value] of Object.entries(values)) {
  const emptyLine = new RegExp(`^${key}=[ \\t]*$`, 'm');
  if (!emptyLine.test(content)) {
    process.stderr.write(`Không thấy dòng "${key}=" để trống trong .env.example\n`);
    process.exit(1);
  }
  content = content.replace(emptyLine, `${key}=${value}`);
}
writeFileSync(rootFile('.env'), content);

process.stdout.write(
  'Đã tạo file .env với mật khẩu ngẫu nhiên.\n' +
    'Tài khoản quản trị: xem 2 dòng ADMIN_SEED_EMAIL và ADMIN_SEED_PASSWORD trong file .env.\n',
);
