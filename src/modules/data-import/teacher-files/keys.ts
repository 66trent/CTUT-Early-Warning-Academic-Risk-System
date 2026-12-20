/**
 * Mã ổn định của bộ dữ liệu chuẩn (docs/rules/10 "Mã ổn định"): KHÔNG dùng id nội bộ Moodle (đổi
 * mỗi lần khôi phục sao lưu). Id nội bộ chỉ ghi ở cột `ma_nguon`.
 */
import { stripDiacritics } from '../parsing/values';
import { vnMinuteKey } from './time';

/** Tên chuẩn hóa: bỏ dấu, chữ thường, gộp khoảng trắng. */
export function normalizeName(name: string): string {
  return stripDiacritics(name).replace(/\s+/g, ' ').trim();
}

/** Cắt phần tên để cả mã không vượt `max` ký tự. */
function fit(prefix: string, name: string, suffix: string, max: number): string {
  const room = Math.max(1, max - prefix.length - suffix.length);
  return `${prefix}${name.slice(0, room)}${suffix}`;
}

/** Mã nhóm: ID number của nhóm, không có thì tên chuẩn hóa. */
export function groupKeyOf(name: string, idNumber: string): string {
  return (idNumber.trim() || normalizeName(name)).slice(0, 100);
}

/** Mã buổi: giờ bắt đầu (giờ Việt Nam) + `|<mã nhóm>` nếu buổi theo nhóm. */
export function sessionKeyOf(start: number, groupKey: string | null): string {
  return groupKey ? `${vnMinuteKey(start)}|${groupKey}`.slice(0, 100) : vnMinuteKey(start);
}

/** Mã bài: ID number, không có thì `<loại>|<tên chuẩn hóa>|<hạn chung hoặc khong-han>`. */
export function activityKeyOf(
  type: 'QUIZ' | 'ASSIGNMENT',
  name: string,
  due: number,
  idNumber: string,
): string {
  if (idNumber.trim()) return idNumber.trim().slice(0, 100);
  const suffix = `|${due > 0 ? vnMinuteKey(due) : 'khong-han'}`;
  return fit(`${type}|`, normalizeName(name), suffix, 100);
}

/** Mã tài liệu: ID number, không có thì `<loại>|<tên chuẩn hóa>`. */
export function resourceKeyOf(type: string, name: string, idNumber: string): string {
  if (idNumber.trim()) return idNumber.trim().slice(0, 150);
  return fit(`${type}|`, normalizeName(name), '', 150);
}

/**
 * Gỡ trùng mã trong 1 lớp học phần: lần trùng đầu thêm `extra` (VD mã nhóm áp dụng), còn trùng
 * thêm `|cm<id>`. Trả mã cuối + có phải gỡ trùng không.
 */
export function uniqueKey(
  used: Set<string>,
  key: string,
  extra: string,
  cmid: number,
  max: number,
): { key: string; changed: boolean } {
  let out = key;
  if (used.has(out) && extra) out = `${key}|${extra}`.slice(0, max);
  if (used.has(out)) out = `${key.slice(0, max - 12)}|cm${cmid}`;
  used.add(out);
  return { key: out, changed: out !== key };
}
