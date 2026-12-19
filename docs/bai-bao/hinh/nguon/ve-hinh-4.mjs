// Sinh hinh-4-do-nhay.svg từ du-lieu/do-nhay-*.json (npm run sensitivity -- --out=…).
// Biểu đồ chấm 2 khung: (a) Kendall τ-b thứ hạng theo điểm, (b) tỷ lệ trùng nhóm 10% đầu.
// Bảng màu phân loại mặc định (đã kiểm validate_palette: đạt CVD) + 3 hình dấu khác nhau để in đen trắng.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = join(HERE, '..', 'du-lieu');
const SERIES = [
  { file: 'do-nhay-v4-10-10.json', name: 'Bộ chuẩn, mốc 10/10 (106 sinh viên)', color: '#257de0', shape: 'circle' },
  { file: 'do-nhay-v4-20-11.json', name: 'Bộ chuẩn, mốc 20/11 (106 sinh viên)', color: '#f47230', shape: 'square' },
  { file: 'do-nhay-perf.json', name: 'Dữ liệu sinh ngẫu nhiên (5.000 sinh viên)', color: '#00a888', shape: 'triangle' },
].map((s) => ({ ...s, data: JSON.parse(readFileSync(join(DATA, s.file), 'utf8')) }));

const W = 238; // bề rộng cột ~8,4 cm (pt)
const LEFT = 62;
const RIGHT = 10;
const ROW = 18;
const vn = (x, d = 2) => x.toFixed(d).replace('.', ',');
const label = (w) =>
  w.ATTENDANCE === w.LMS && w.LMS === w.ACADEMIC
    ? 'bằng nhau (⅓)'
    : [w.ATTENDANCE, w.LMS, w.ACADEMIC].map((x) => vn(x, 1)).join(' / ');
const scenarios = SERIES[0].data.results.map((r) => label(r.weights));

function marker(shape, x, y, color) {
  const ring = 'stroke="#fff" stroke-width="0.8"';
  if (shape === 'circle') return `<circle cx="${x}" cy="${y}" r="2.8" fill="${color}" ${ring}/>`;
  if (shape === 'square')
    return `<rect x="${x - 2.6}" y="${y - 2.6}" width="5.2" height="5.2" fill="${color}" ${ring}/>`;
  return `<path d="M${x},${y - 3.2} L${x + 3},${y + 2.4} L${x - 3},${y + 2.4} z" fill="${color}" ${ring}/>`;
}

function panel(top, title, min, max, ticks, value, fmt) {
  const plotW = W - LEFT - RIGHT;
  const sx = (v) => LEFT + ((v - min) / (max - min)) * plotW;
  const h = scenarios.length * ROW;
  const out = [`<text x="4" y="${top}" class="t">${title}</text>`];
  const y0 = top + 8;
  for (const t of ticks) {
    out.push(
      `<line x1="${sx(t)}" y1="${y0}" x2="${sx(t)}" y2="${y0 + h}" stroke="#e1e1e1" stroke-width="0.5"/>`,
      `<text x="${sx(t)}" y="${y0 + h + 9}" text-anchor="middle" class="ax">${fmt(t)}</text>`,
    );
  }
  out.push(
    `<line x1="${LEFT}" y1="${y0 + h}" x2="${W - RIGHT}" y2="${y0 + h}" stroke="#666" stroke-width="0.6"/>`,
  );
  scenarios.forEach((name, i) => {
    const cy = y0 + i * ROW + ROW / 2;
    out.push(`<text x="${LEFT - 5}" y="${cy + 2.8}" text-anchor="end" class="ax">${name}</text>`);
    SERIES.forEach((s, k) => {
      const v = value(s.data.results[i]);
      out.push(marker(s.shape, sx(v), cy + (k - 1) * 5, s.color));
    });
  });
  return { svg: out.join('\n'), bottom: y0 + h + 12 };
}

const legendTop = 8;
const legend = SERIES.map((s, k) => {
  const y = legendTop + k * 11;
  return `${marker(s.shape, 10, y, s.color)}<text x="18" y="${y + 2.8}" class="ax">${s.name}</text>`;
}).join('\n');

const a = panel(
  50,
  '(a) Kendall τ-b, thứ hạng theo điểm ưu tiên',
  0.88,
  1,
  [0.88, 0.92, 0.96, 1],
  (r) => r.tauScore,
  (t) => vn(t),
);
const b = panel(
  a.bottom + 14,
  '(b) Trùng nhóm 10% điểm cao nhất (%)',
  80,
  100,
  [80, 85, 90, 95, 100],
  (r) => (100 * r.top10Overlap) / r.top10Size,
  (t) => String(t),
);
const H = Math.ceil(b.bottom + 12);
const axisNote = `<text x="4" y="${H - 3}" class="ax" font-style="italic">Trục dọc: trọng số điểm danh / LMS / học lực; gốc 0,4 / 0,3 / 0,3.</text>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Times New Roman, serif" font-size="8" fill="#191919">
  <!-- Hình 4. Độ nhạy thứ hạng ưu tiên theo trọng số. Sinh bằng ve-hinh-4.mjs — đừng sửa tay. -->
  <style>.t{font-weight:bold;font-size:8.5}.ax{font-size:7.5;fill:#333}</style>
${legend}
${a.svg}
${b.svg}
${axisNote}
</svg>
`;
writeFileSync(join(HERE, 'hinh-4-do-nhay.svg'), svg);
console.log('hinh-4-do-nhay.svg', W, H);
