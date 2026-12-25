/**
 * Thời gian của lệnh ghép 4 file (docs/rules/12). Việt Nam không đổi giờ mùa hè → lệch cố định
 * +07:00. Nhật ký / file xuất của Moodle ghi giờ theo múi giờ của người tải (giảng viên ở Việt Nam).
 */

const VN_OFFSET_SECONDS = 7 * 3600;
const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** Giây Unix → các thành phần ngày giờ Việt Nam. */
function vnParts(seconds: number) {
  const d = new Date((seconds + VN_OFFSET_SECONDS) * 1000);
  return {
    y: d.getUTCFullYear(),
    mo: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    h: d.getUTCHours(),
    mi: d.getUTCMinutes(),
    s: d.getUTCSeconds(),
  };
}

/** `2027-02-15T07:30:00+07:00` — định dạng thời điểm của bộ dữ liệu chuẩn. */
export function vnIso(seconds: number): string {
  const p = vnParts(seconds);
  return `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}+07:00`;
}

/** `2027-02-15` — ngày giờ Việt Nam. */
export function vnDate(seconds: number): string {
  return vnIso(seconds).slice(0, 10);
}

/** `2027-02-15T07:30` — phần mã ổn định của buổi / bài (docs/rules/10). */
export function vnMinuteKey(seconds: number): string {
  return vnIso(seconds).slice(0, 16);
}

/** Ngày giờ "trên đồng hồ" Việt Nam → giây Unix. */
export function vnWallClockToSeconds(
  y: number,
  mo: number,
  d: number,
  h = 0,
  mi = 0,
  s = 0,
): number | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  const ms = Date.UTC(y, mo - 1, d, h, mi, s);
  const check = new Date(ms);
  if (check.getUTCDate() !== d || check.getUTCMonth() !== mo - 1) return null;
  return ms / 1000 - VN_OFFSET_SECONDS;
}

const DMY = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/;
const YMD = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Ô "Thời gian" của nhật ký → giây Unix. Moodle tiếng Anh ghi `1/09/25, 08:00:00` (ngày/tháng/năm
 * 2 số); nhận thêm năm 4 số, không có giây, `YYYY-MM-DD HH:mm:ss`, ô kiểu ngày của Excel.
 */
export function parseLogTime(cell: unknown): number | null {
  if (cell instanceof Date) {
    // exceljs trả ô ngày dưới dạng giờ UTC = giờ trên đồng hồ.
    return Math.round(cell.getTime() / 1000) - VN_OFFSET_SECONDS;
  }
  const text = typeof cell === 'string' ? cell.trim() : '';
  const dmy = DMY.exec(text);
  if (dmy) {
    const year = Number(dmy[3]);
    return vnWallClockToSeconds(
      year < 100 ? 2000 + year : year,
      Number(dmy[2]),
      Number(dmy[1]),
      Number(dmy[4]),
      Number(dmy[5]),
      Number(dmy[6] ?? 0),
    );
  }
  const ymd = YMD.exec(text);
  if (ymd) {
    const [y, mo, d, h, mi, s] = [1, 2, 3, 4, 5, 6].map((i) => Number(ymd[i] ?? 0));
    return vnWallClockToSeconds(y ?? 0, mo ?? 0, d ?? 0, h, mi, s);
  }
  return null;
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const SESSION_HEADER =
  /^(\d{1,2}) ([a-z]{3,4}\.?|(?:thg|th|tháng) ?\d{1,2}),? (\d{4}),? (\d{1,2})[.:](\d{2}) ?(am|pm|sa|ch)/i;

/**
 * Tiêu đề cột buổi của file điểm danh → giây Unix. Tiếng Anh `10 Sept 2025 1.20PM …`, gói tiếng Việt của
 * Moodle 4.1 `7 thg 1 2026 7.00AM …`. Định dạng khác → null, lệnh ghép ghép cột theo thứ tự buổi.
 */
export function parseSessionHeader(text: string): number | null {
  const m = SESSION_HEADER.exec(text.trim().normalize('NFC'));
  const name = (m?.[2] ?? '').toLowerCase().replace('.', '');
  const month = MONTHS[name] ?? Number(/\d+$/.exec(name)?.[0] ?? 0);
  if (!m || !month) return null;
  let hour = Number(m[4]) % 12;
  if (['pm', 'ch'].includes((m[6] ?? '').toLowerCase())) hour += 12;
  return vnWallClockToSeconds(Number(m[3]), month, Number(m[1]), hour, Number(m[5]));
}
