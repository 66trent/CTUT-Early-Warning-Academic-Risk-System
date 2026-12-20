import { AttendanceMark } from '@/db/enums';
import { stripDiacritics } from '../../parsing/values';

/**
 * Đoán trạng thái P/L/E/A của 1 ký hiệu điểm danh theo mô tả rồi theo ký hiệu (docs/rules/10
 * `AttendanceStatusMap`). Chỉ là GỢI Ý — Admin luôn xác nhận trước khi nạp. Ưu tiên mô tả vì gói
 * tiếng Việt / giảng viên có thể đổi ký hiệu (VD "P" = "Có phép" thay vì "Present").
 * Không đoán được → null (Admin phải chọn).
 */
const DESCRIPTION_RULES: readonly [RegExp, AttendanceMark][] = [
  // "có phép" trước "vắng" — "vắng có phép" là E, không phải A.
  [/\b(co phep|excused)\b/, AttendanceMark.E],
  [/\b(khong phep|unexcused)\b/, AttendanceMark.A],
  [/\b(tre|muon|late)\b/, AttendanceMark.L],
  [/\b(co mat|hien dien|present)\b/, AttendanceMark.P],
  [/\b(vang|absent)\b/, AttendanceMark.A],
];

/** Ký hiệu mặc định của mod_attendance (tiếng Anh) + vài ký hiệu tiếng Việt phổ biến. */
const ACRONYM_RULES: Readonly<Record<string, AttendanceMark>> = {
  P: AttendanceMark.P,
  L: AttendanceMark.L,
  E: AttendanceMark.E,
  A: AttendanceMark.A,
  CM: AttendanceMark.P,
  M: AttendanceMark.L,
  T: AttendanceMark.L,
  CP: AttendanceMark.E,
  V: AttendanceMark.A,
  KP: AttendanceMark.A,
};

export function guessAttendanceMark(
  acronym: string,
  description: string | null,
): AttendanceMark | null {
  const text = stripDiacritics(description ?? '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (text) {
    for (const [pattern, mark] of DESCRIPTION_RULES) {
      if (pattern.test(text)) return mark;
    }
  }
  return ACRONYM_RULES[stripDiacritics(acronym).trim().toUpperCase()] ?? null;
}

/** Trạng thái trong cột `trang_thai` của file: `P`/`L`/`E`/`A`; trống → null. */
export function parseMark(raw: string | undefined): AttendanceMark | null | 'invalid' {
  const text = (raw ?? '').trim().toUpperCase();
  if (!text) return null;
  return (Object.values(AttendanceMark) as string[]).includes(text)
    ? (text as AttendanceMark)
    : 'invalid';
}
