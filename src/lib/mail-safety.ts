/**
 * Học kỳ chạy lại (Phase 16, docs/rules/11 — người dùng chốt 2026-12-20): thư chỉ được ra MailHog
 * cục bộ. Hàm thuần, dùng chung cho lệnh chạy lại (lớp 1) và worker gửi thư (lớp 2).
 */
const LOCAL_MAIL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'mailhog']);
export const MAILHOG_SMTP_PORT = 1025;

/** SMTP là MailHog cục bộ: máy chủ localhost / 127.0.0.1 / ::1 / mailhog VÀ cổng 1025. */
export function isLocalMailCatcher(host: string, port: number): boolean {
  return LOCAL_MAIL_HOSTS.has(host.trim().toLowerCase()) && port === MAILHOG_SMTP_PORT;
}
