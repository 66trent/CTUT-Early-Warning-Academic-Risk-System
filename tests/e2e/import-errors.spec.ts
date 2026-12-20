import { expect, test } from '@playwright/test';
import { confirmAction, pickOption, quickLogin } from './helpers';

/**
 * Luồng 1 (docs/rules/02): nạp 2 file danh sách sinh viên 1 lần (Phase 8f), 1 file có dòng lỗi →
 * xem dòng lỗi kèm tên file → tải file lỗi → nạp phần đúng → sửa và nạp lại → hoàn tác cả 2 lô để
 * trả dữ liệu demo về như cũ. (Trước 2026-12-20 dùng file điểm danh theo tiết — loại đó đã ngừng
 * tự tải lên, docs/rules/12.) MSSV `…98x` không có trong bộ demo → dòng thêm mới, hoàn tác được.
 * Tên file KHÔNG bắt đầu bằng `tst-` (tên đó dành cho dọn dữ liệu của test tích hợp).
 */
const HEADER = 'mssv,ho_ten,email,ma_lop_sinh_hoat,trang_thai_hoc_vu';
const row = (mssv: string, name: string, classId = 'KTPM2411') =>
  `${mssv},${name},e2e.${mssv.toLowerCase()}@student.ctuet.edu.vn,${classId},ACTIVE`;
const GOOD_A = row('KTPM2411981', 'Thử Nghiệm Một');
const GOOD_B = row('KTPM2411982', 'Thử Nghiệm Hai');
/** Lớp sinh hoạt không tồn tại → `CLASS_NOT_FOUND`. */
const BAD = row('KTPM2411983', 'Thử Nghiệm Ba', 'KHONGCO2411');
const FIXED = row('KTPM2411983', 'Thử Nghiệm Ba');

const csv = (...rows: string[]) => Buffer.from(`﻿${[HEADER, ...rows].join('\r\n')}\r\n`);

test('nhập 2 file 1 lần có dòng lỗi, tải file lỗi, sửa và nhập lại', async ({ page }) => {
  await quickLogin(page, 'Quản trị viên');

  // 1. Tải lên 2 file cùng lúc — file thứ 2 có 1 dòng lớp sinh hoạt không tồn tại.
  await page.goto('/admin/imports');
  await pickOption(page, 'Loại dữ liệu', 'Danh sách sinh viên');
  await page.locator('#import-file').setInputFiles([
    { name: 'e2e-sinh-vien-a.csv', mimeType: 'text/csv', buffer: csv(GOOD_A) },
    { name: 'e2e-sinh-vien-b.csv', mimeType: 'text/csv', buffer: csv(GOOD_B, BAD) },
  ]);
  await expect(page.getByText('Đã chọn 2 file')).toBeVisible();
  await page.getByRole('button', { name: 'Tải 2 file lên và kiểm tra' }).click();
  await expect(page).toHaveURL(/\/admin\/imports\/[0-9a-f-]{36}$/);
  const parentUrl = page.url();
  await expect(page.getByText('Chờ xác nhận').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Các file trong lần nhập (2)')).toBeVisible();
  await expect(page.getByText('Dòng lỗi (1)')).toBeVisible();
  await expect(page.getByText('KTPM2411983').first()).toBeVisible();

  // 2. File lỗi tải về được, có dòng sai và tên file chứa dòng đó.
  const errorHref = await page
    .getByRole('link', { name: 'Tải file lỗi để sửa' })
    .getAttribute('href');
  const errorFile = await page.request.get(errorHref ?? '');
  expect(errorFile.ok()).toBe(true);
  const errorCsv = await errorFile.text();
  expect(errorCsv).toContain('KTPM2411983');
  expect(errorCsv).toContain('e2e-sinh-vien-b.csv');

  // 3. Nạp phần đúng của cả 2 file.
  await confirmAction(page, 'Xác nhận nhập 2 dòng', 'Nhập dữ liệu');
  await expect(page.getByText('Đã nhập dữ liệu')).toBeVisible({ timeout: 30_000 });

  // 4. Sửa dòng lỗi (đổi sang lớp có thật) và nạp lại — chỉ dòng đã sửa được thêm.
  await page.getByRole('link', { name: 'Nhập lại file đã sửa' }).click();
  await expect(page).toHaveURL(/parent=/);
  await page
    .locator('#import-file')
    .setInputFiles({ name: 'e2e-sinh-vien-da-sua.csv', mimeType: 'text/csv', buffer: csv(FIXED) });
  await page.getByRole('button', { name: 'Nhập lại file đã sửa' }).click();
  await expect(page).toHaveURL(/\/admin\/imports\/[0-9a-f-]{36}$/);
  await expect(page.getByText('Chờ xác nhận').first()).toBeVisible({ timeout: 30_000 });
  await confirmAction(page, 'Xác nhận nhập 1 dòng', 'Nhập dữ liệu');
  await expect(page.getByText('Đã nhập dữ liệu')).toBeVisible({ timeout: 30_000 });

  // 5. Dọn: hoàn tác lô nạp lại rồi lô gốc.
  await confirmAction(page, 'Hoàn tác đợt nhập', 'Hoàn tác');
  await expect(page.getByText('Đã hoàn tác').first()).toBeVisible({ timeout: 30_000 });
  await page.goto(parentUrl);
  await confirmAction(page, 'Hoàn tác đợt nhập', 'Hoàn tác');
  await expect(page.getByText('Đã hoàn tác').first()).toBeVisible({ timeout: 30_000 });
});
