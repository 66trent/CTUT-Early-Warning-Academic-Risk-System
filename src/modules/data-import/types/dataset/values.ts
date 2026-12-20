/**
 * Đọc giá trị ô của bộ dữ liệu chuẩn bản 3 (docs/rules/12). Hàm thuần. Khác file bản 2: thời
 * gian là ISO 8601 CÓ múi giờ (`2027-02-15T07:30:00+07:00`) — không đoán múi giờ.
 */
import { LEARNING_RESOURCE_TYPES, type LearningResourceType } from '@/db/enums';
import {
  hasLostDiacritics,
  LOST_DIACRITICS_HINT,
  type Parsed,
  stripDiacritics,
} from '../../parsing/values';

const ok = <T>(value: T): Parsed<T> => ({ ok: true, value });
const fail = <T>(message: string): Parsed<T> => ({ ok: false, message });

const ISO_INSTANT =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;

/** Thời điểm ISO 8601 có múi giờ → chuỗi ISO UTC (`toISOString`). */
export function parseInstant(raw: string): Parsed<string> {
  const text = raw.trim();
  const match = ISO_INSTANT.exec(text);
  if (!match) {
    return fail(`Thời điểm "${raw}" phải theo ISO 8601 có múi giờ, VD 2027-02-15T07:30:00+07:00.`);
  }
  const [month, day, hour, minute, second] = [2, 3, 4, 5, 6].map((i) => Number(match[i] ?? 0));
  const date = new Date(text);
  const monthDays = new Date(Date.UTC(Number(match[1]), month ?? 0, 0)).getUTCDate();
  if (
    Number.isNaN(date.getTime()) ||
    (month ?? 0) < 1 ||
    (month ?? 0) > 12 ||
    (day ?? 0) < 1 ||
    (day ?? 0) > monthDays ||
    (hour ?? 0) > 23 ||
    (minute ?? 0) > 59 ||
    (second ?? 0) > 59
  ) {
    return fail(`Thời điểm "${raw}" không tồn tại.`);
  }
  return ok(date.toISOString());
}

/** Ô thời điểm tùy chọn: trống → null. */
export function optionalInstant(raw: string | undefined): Parsed<string | null> {
  const text = (raw ?? '').trim();
  return text ? parseInstant(text) : ok(null);
}

/** Ngày `YYYY-MM-DD` (ngày giờ Việt Nam, không múi giờ). */
export function parseIsoDate(raw: string): Parsed<string> {
  const text = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return fail(`Ngày "${raw}" phải dạng YYYY-MM-DD, VD 2027-02-15.`);
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const monthDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (m < 1 || m > 12 || d < 1 || d > monthDays) return fail(`Ngày "${raw}" không tồn tại.`);
  return ok(text);
}

const TRUE_WORDS = new Set(['1', 'true', 'co', 'x', 'yes']);
const FALSE_WORDS = new Set(['0', 'false', 'khong', 'no']);

/** Cờ đúng / sai (`1`/`0`, `true`/`false`, `có`/`không`); trống → null (không biết). */
export function parseFlag(raw: string | undefined): Parsed<boolean | null> {
  const text = stripDiacritics(raw ?? '').trim();
  if (!text) return ok(null);
  if (TRUE_WORDS.has(text)) return ok(true);
  if (FALSE_WORDS.has(text)) return ok(false);
  return fail(`"${raw}" phải là 1 (có) hoặc 0 (không).`);
}

/** Số nguyên không âm (đếm). */
export function parseCount(raw: string | undefined, label: string): Parsed<number> {
  const text = (raw ?? '').trim();
  if (!/^\d+$/.test(text)) return fail(`${label} phải là số nguyên không âm, nhận "${raw ?? ''}".`);
  return ok(Number(text));
}

/** Số thực không âm, dấu `.` (bộ dữ liệu chuẩn do máy sinh — không nhận dấu phẩy). */
export function parseNonNegative(raw: string | undefined, label: string): Parsed<number> {
  const text = (raw ?? '').trim();
  if (!/^\d+(\.\d+)?$/.test(text))
    return fail(`${label} phải là số không âm, nhận "${raw ?? ''}".`);
  return ok(Number(text));
}

/** Mã ổn định (buổi, bài, nhóm, tài liệu): không trống, ≤ `max` ký tự, không ký tự điều khiển. */
export function parseKey(raw: string | undefined, label: string, max: number): Parsed<string> {
  const text = (raw ?? '').trim();
  if (!text) return fail(`${label} không được để trống.`);
  if (text.length > max) return fail(`${label} tối đa ${max} ký tự.`);
  if (/[\u0000-\u001f]/.test(text)) return fail(`${label} có ký tự không hợp lệ.`);
  return ok(text);
}

/** Văn bản hiển thị (tên bài, mô tả…): trống → null; mất dấu tiếng Việt → lỗi. */
export function parseText(
  raw: string | undefined,
  label: string,
  max: number,
): Parsed<string | null> {
  const text = (raw ?? '').trim().replace(/\s+/g, ' ');
  if (!text) return ok(null);
  if (text.length > max) return fail(`${label} tối đa ${max} ký tự.`);
  if (hasLostDiacritics(text)) return fail(`${label} "${text}" ${LOST_DIACRITICS_HINT}`);
  return ok(text);
}

/** Mã sinh viên (chữ hoa). */
export function parseStudentId(raw: string | undefined): Parsed<string> {
  const text = (raw ?? '').trim().toUpperCase();
  return /^[A-Z0-9]{3,20}$/.test(text)
    ? ok(text)
    : fail('Mã số sinh viên gồm 3–20 chữ cái hoặc chữ số, không để trống.');
}

/** Mã lớp học phần (chữ hoa). */
export function parseSectionCode(raw: string | undefined): Parsed<string> {
  const text = (raw ?? '').trim().toUpperCase();
  return /^[A-Z0-9._-]{4,30}$/.test(text)
    ? ok(text)
    : fail('Mã lớp học phần gồm 4–30 chữ cái hoặc chữ số, không để trống.');
}

/** Bài / tài liệu áp dụng cho ai: không có = cả lớp học phần (docs/rules/10 `ContentAudience`). */
export interface Audience {
  groups: string[];
  students: string[];
}

/** `ap_dung`: trống = cả lớp; `nhom:<mã>` / `mssv:<mã>` cách nhau `;`. */
export function parseAudience(raw: string | undefined): Parsed<Audience | null> {
  const text = (raw ?? '').trim();
  if (!text) return ok(null);
  const audience: Audience = { groups: [], students: [] };
  for (const part of text
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)) {
    const [kind = '', ...rest] = part.split(':');
    const value = rest.join(':').trim();
    if (kind.trim().toLowerCase() === 'nhom' && value && value.length <= 100) {
      audience.groups.push(value);
    } else if (kind.trim().toLowerCase() === 'mssv' && /^[A-Za-z0-9]{3,20}$/.test(value)) {
      audience.students.push(value.toUpperCase());
    } else {
      return fail(`Áp dụng cho "${part}" không đúng dạng nhom:<mã nhóm> hoặc mssv:<mã số>.`);
    }
  }
  if (audience.groups.length + audience.students.length === 0) {
    return fail(`Áp dụng cho "${raw}" không có nhóm hoặc sinh viên nào.`);
  }
  audience.groups = [...new Set(audience.groups)];
  audience.students = [...new Set(audience.students)];
  return ok(audience);
}

const RESOURCE_TYPE_ALIASES: Record<string, LearningResourceType> = {
  tep: 'FILE',
  duong_dan: 'URL',
  trang: 'PAGE',
  thu_muc: 'FOLDER',
  sach: 'BOOK',
  khac: 'OTHER',
};

/** Loại tài liệu: mã chuẩn (`FILE`, `URL`…) hoặc nhãn tiếng Việt không dấu. */
export function parseResourceType(raw: string | undefined): Parsed<LearningResourceType> {
  const key = stripDiacritics(raw ?? '')
    .trim()
    .replace(/[\s-]+/g, '_');
  const upper = key.toUpperCase();
  const found = LEARNING_RESOURCE_TYPES.find((t) => t === upper) ?? RESOURCE_TYPE_ALIASES[key];
  return found
    ? ok(found)
    : fail(`Loại tài liệu "${raw ?? ''}" phải là 1 trong ${LEARNING_RESOURCE_TYPES.join(', ')}.`);
}
