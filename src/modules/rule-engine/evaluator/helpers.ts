import { z } from 'zod';
import { Severity, SEVERITY_ORDER } from '@/db/enums';

export const severitySchema = z.enum(Severity);

export const severityRank = (s: Severity) => SEVERITY_ORDER.indexOf(s);

export function maxSeverity(values: readonly Severity[]): Severity | null {
  return values.reduce<Severity | null>(
    (max, s) => (max === null || severityRank(s) > severityRank(max) ? s : max),
    null,
  );
}

/** Dải phần trăm nguyên; `gt` = vượt quá (VD > 20%). Dùng cho ATT-01. */
export const percentBandsSchema = z
  .array(
    z.object({
      percent: z.number().int().min(1).max(100),
      op: z.enum(['gte', 'gt']),
      severity: severitySchema,
    }),
  )
  .min(1);

/** Mức cao nhất khớp `part / whole` theo dải — so sánh số nguyên `part × 100` với `% × whole`. */
export function matchPercentBands(
  bands: z.infer<typeof percentBandsSchema>,
  part: number,
  whole: number,
): { severity: Severity | null; exceeded: number | null } {
  const matched = bands.filter((b) =>
    b.op === 'gt' ? part * 100 > b.percent * whole : part * 100 >= b.percent * whole,
  );
  const severity = maxSeverity(matched.map((b) => b.severity));
  const top = matched.find((b) => b.op === 'gt' && b.severity === severity);
  return { severity, exceeded: top?.percent ?? null };
}

export const DAY_MS = 24 * 3600 * 1000;

/** Phần trăm kiểu Việt Nam, 1 chữ số thập phân: 0.2333 → "23,3%". */
export function formatPercent(ratio: number): string {
  return `${(Math.round(ratio * 1000) / 10).toLocaleString('vi-VN')}%`;
}

/** Số kiểu Việt Nam: 0.33 → "0,33". */
export function formatNumber(value: number, digits = 2): string {
  return (Math.round(value * 10 ** digits) / 10 ** digits).toLocaleString('vi-VN');
}

/** Ngày giờ Việt Nam dạng `dd/mm/yyyy`. */
export function formatVnDate(date: Date): string {
  return date.toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/** Ngày `YYYY-MM-DD` theo giờ Việt Nam (cho inputSnapshot). */
export function vnDateKey(date: Date): string {
  return new Date(date.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}
