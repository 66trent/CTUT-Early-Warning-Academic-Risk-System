// Xuất hình bài báo: SVG (1 đơn vị = 1 pt) → PNG + TIFF 600 dpi (LZW) qua Playwright + Pillow.
// Chạy từ gốc repo: node docs/bai-bao/hinh/nguon/xuat-hinh.mjs [tên-tệp.svg ...]
// Hình 3 là ảnh chụp (PNG 4×) — chỉ đổi sang TIFF 600 dpi theo bề rộng cột 8,5 cm.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const DIR = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(DIR, '..');
const DPI = 600;
const SCALE = DPI / 72; // 1 pt = 1/72 inch

(async () => {
  const names = process.argv.slice(2).length
    ? process.argv.slice(2)
    : readdirSync(DIR).filter((f) => f.endsWith('.svg'));
  const browser = await chromium.launch();
  for (const name of names) {
    const svg = readFileSync(join(DIR, name), 'utf8');
    const [, w, h] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    const page = await browser.newPage({
      viewport: { width: Math.ceil(+w), height: Math.ceil(+h) },
      deviceScaleFactor: SCALE,
    });
    await page.setContent(
      `<html><body style="margin:0;background:#fff">${svg}</body></html>`,
    );
    const png = join(OUT, name.replace(/\.svg$/, '.png'));
    await page.locator('svg').first().screenshot({ path: png });
    await page.close();
    console.log('png', png);
  }
  await browser.close();
  // PNG → TIFF có ghi 600 dpi (Pillow).
  execFileSync('python', ['-X', 'utf8', join(DIR, 'png-sang-tiff.py'), OUT, String(DPI)], { stdio: 'inherit' });
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
