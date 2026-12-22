import { expect, test } from '@playwright/test';
import { quickLogin } from './helpers';

/**
 * Luồng 2 (docs/rules/02): Cố vấn học tập vào tổng quan → danh sách cảnh báo → mở cảnh báo →
 * xác nhận đã xem (ô "Gửi email cho sinh viên" bật sẵn — Phase 12) → MailHog nhận thư → ghi can
 * thiệp → cảnh báo "Đang xử lý". Đổi trạng thái cảnh báo — chạy `demo:reset` sau đó nếu cần
 * trạng thái ban đầu. Cần đã có cảnh báo của KTPM2411903 (`demo:reset -- --yes --evaluate=3`).
 */
const MAILHOG = process.env.MAILHOG_URL ?? 'http://127.0.0.1:8025';

async function mailCountTo(address: string): Promise<number> {
  const res = await fetch(`${MAILHOG}/api/v2/search?kind=to&query=${encodeURIComponent(address)}`);
  return ((await res.json()) as { total: number }).total;
}
test('Cố vấn học tập xác nhận cảnh báo và ghi can thiệp', async ({ page }) => {
  await quickLogin(page, 'Cố vấn học tập GV001');
  await expect(page).toHaveURL(/\/advisor$/);
  await page.goto('/advisor/alerts?q=KTPM2411903');

  const row = page.getByRole('row', { name: /KTPM2411903/ });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Xem' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('Nguyễn Bảo Thy').first()).toBeVisible();

  const acknowledge = sheet.getByRole('button', { name: 'Xác nhận đã xem' });
  if (await acknowledge.isVisible()) {
    await expect(sheet.getByLabel('Gửi email cho sinh viên khi xác nhận')).toBeChecked();
    const email = 'thy.ktpm2411903@student.ctuet.edu.vn';
    const before = await mailCountTo(email);
    await acknowledge.click();
    await expect(page.getByText('Đã xác nhận và gửi email cho Nguyễn Bảo Thy')).toBeVisible();
    await expect(sheet.getByText(/^Đã gửi lúc/)).toBeVisible();
    await expect.poll(() => mailCountTo(email), { timeout: 15_000 }).toBe(before + 1);
  }

  const content = `Gọi điện hỏi lý do vắng (e2e ${Date.now()}), sinh viên cam kết đi học đầy đủ.`;
  await sheet.getByLabel('Nội dung đã trao đổi').fill(content);
  await sheet.getByRole('button', { name: 'Lưu can thiệp' }).click();
  await expect(sheet.getByText(content)).toBeVisible();
  await expect(sheet.getByText('Đang xử lý').first()).toBeVisible();
});
