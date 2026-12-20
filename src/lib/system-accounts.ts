/**
 * Tài khoản hệ thống (Phase 10c — người dùng chốt 2026-11-08, docs/tich-hop-moodle.md 9c; Phase 16 —
 * docs/rules/09): người thực hiện lô nạp / lần đồng bộ / lần đánh giá / Audit Log do máy tạo. Không
 * đăng nhập được: `SUSPENDED`, không có tài khoản Better Auth, email đuôi `.invalid` (tên miền dành
 * riêng, không bao giờ khớp `STAFF_EMAIL_DOMAIN`). Không đặt trong file service có `getDataSource`
 * (bẫy #28).
 */
export const MOODLE_SYSTEM_USER_ID = 'SYSTEM_MOODLE';
export const MOODLE_SYSTEM_USER_NAME = 'Đồng bộ Moodle (hệ thống)';
export const MOODLE_SYSTEM_USER_EMAIL = 'dong-bo-moodle@he-thong.invalid';

/** Lệnh chạy lại theo tuần cho NCKH (Phase 16). */
export const REPLAY_SYSTEM_USER_ID = 'SYSTEM_REPLAY';
export const REPLAY_SYSTEM_USER_NAME = 'Chạy lại theo tuần (hệ thống)';
export const REPLAY_SYSTEM_USER_EMAIL = 'chay-lai@he-thong.invalid';

export const SYSTEM_ACCOUNTS = [
  {
    userId: MOODLE_SYSTEM_USER_ID,
    fullName: MOODLE_SYSTEM_USER_NAME,
    email: MOODLE_SYSTEM_USER_EMAIL,
  },
  {
    userId: REPLAY_SYSTEM_USER_ID,
    fullName: REPLAY_SYSTEM_USER_NAME,
    email: REPLAY_SYSTEM_USER_EMAIL,
  },
] as const;

export const SYSTEM_USER_IDS: readonly string[] = SYSTEM_ACCOUNTS.map((a) => a.userId);

export function isSystemAccount(userId: string | null | undefined): boolean {
  return !!userId && SYSTEM_USER_IDS.includes(userId);
}

/** Nhãn ngắn cho dòng "bởi …" của đợt nhập / lần chạy do máy tạo. */
export function systemAccountLabel(userId: string | null | undefined): string | null {
  if (userId === MOODLE_SYSTEM_USER_ID) return 'đồng bộ tự động';
  if (userId === REPLAY_SYSTEM_USER_ID) return 'lệnh chạy lại theo tuần';
  return null;
}
