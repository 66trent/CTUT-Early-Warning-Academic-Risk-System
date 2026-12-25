/**
 * Danh sách sinh viên của khóa + ghép id nội bộ Moodle (trong nhật ký) → MSSV. Nguồn chính: file
 * điểm danh có cột ID number (MSSV) và cột Student ID (id nội bộ). Thiếu cột → ghép theo họ tên
 * với sổ điểm / nhật ký; tên trùng thì không ghép (báo cáo).
 */
import { labelKey } from '../parsing/values';
import type { AttendanceExport, AttendanceRow } from './attendance';
import { CheckList } from './checks';
import type { GradebookExport } from './gradebook';
import type { LogEvent } from './logs';

/** Nhãn cột MSSV (core `idnumber`): tiếng Anh, "Mã số ID" của gói tiếng Việt Moodle 4.1, vài cách gọi khác. */
export const ID_NUMBER_ALIASES = [
  'id_number',
  'idnumber',
  'ma_so_id',
  'ma_so',
  'so_id',
  'ma_dinh_danh',
];
/** Nhãn cột id nội bộ của file điểm danh (`studentid` của mod_attendance). */
const INTERNAL_ID_ALIASES = ['student_id', 'id_sinh_vien', 'ma_id'];
const LAST_NAME_ALIASES = ['last_name', 'ho', 'ho_dem', 'ho_va_ten_dem'];
/** "Tên đệm và tên" là nhãn của gói tiếng Việt Moodle 4.1 (đi cùng "Họ"). */
const FIRST_NAME_ALIASES = ['first_name', 'ten', 'ten_dem_va_ten'];
export const GROUPS_ALIASES = ['groups', 'nhom', 'cac_nhom'];

export interface RosterStudent {
  mssv: string;
  lastName: string;
  firstName: string;
  attendance: AttendanceRow;
}

export interface Roster {
  students: RosterStudent[];
  /** id nội bộ Moodle → MSSV. */
  byInternalId: Map<number, string>;
  /** MSSV có trong sổ điểm (cột ID number hoặc ghép tên). */
  gradebookMssv: (string | null)[];
  idSource: 'ID_COLUMN' | 'NAME_MATCH';
  internalIdSource: 'ID_COLUMN' | 'NAME_MATCH';
}

export const pickKey = (keys: readonly string[], aliases: readonly string[]) =>
  aliases.find((a) => keys.includes(a)) ?? null;

const fullNames = (first: string, last: string) => [
  labelKey(`${first} ${last}`),
  labelKey(`${last} ${first}`),
];

/** 1 dòng của file có danh sách sinh viên (điểm danh, sổ điểm), chưa ghép với file khác. */
export interface FilePerson {
  /** MSSV; trống khi file không có cột mã. */
  id: string;
  lastName: string;
  firstName: string;
  /** Họ tên chuẩn hóa theo cả 2 thứ tự; rỗng khi file không có cột tên. */
  names: string[];
}

export function filePeople(
  rows: readonly { identity: Record<string, string> }[],
  idColumn?: string,
): FilePerson[] {
  const keys = Object.keys(rows[0]?.identity ?? {});
  const idKey = idColumn ? labelKey(idColumn) : pickKey(keys, ID_NUMBER_ALIASES);
  const firstKey = pickKey(keys, FIRST_NAME_ALIASES);
  const lastKey = pickKey(keys, LAST_NAME_ALIASES);
  return rows.map(({ identity }) => {
    const firstName = firstKey ? (identity[firstKey] ?? '') : '';
    const lastName = lastKey ? (identity[lastKey] ?? '') : '';
    return {
      id: idKey ? (identity[idKey] ?? '').toUpperCase() : '',
      lastName,
      firstName,
      names: firstName || lastName ? fullNames(firstName, lastName) : [],
    };
  });
}

/** Tên → MSSV; tên xuất hiện ở ≥ 2 MSSV khác nhau bị loại (không đoán). */
function nameIndex(pairs: { first: string; last: string; mssv: string }[]) {
  const index = new Map<string, Set<string>>();
  for (const p of pairs) {
    for (const n of fullNames(p.first, p.last)) {
      const set = index.get(n) ?? new Set<string>();
      set.add(p.mssv);
      index.set(n, set);
    }
  }
  return (name: string): { mssv: string | null; ambiguous: boolean } => {
    const set = index.get(labelKey(name));
    if (!set) return { mssv: null, ambiguous: false };
    return set.size === 1
      ? { mssv: [...set][0] ?? null, ambiguous: false }
      : { mssv: null, ambiguous: true };
  };
}

const ON_OTHER_USER = new Set([
  'user_graded',
  'extension',
  'group_added',
  'group_removed',
  'enrolled',
  'unenrolled',
]);

/**
 * Giảng viên / trợ giảng = người tạo hoạt động hoặc tác động lên NGƯỜI KHÁC (chấm, gia hạn, thêm
 * nhóm, ghi danh). Sinh viên cũng là "người thực hiện" của vài sự kiện về chính mình (trắc nghiệm tự
 * chấm, tự ghi danh vào nhóm) — không tính.
 */
export function teacherIds(events: readonly LogEvent[]): Set<number> {
  const out = new Set<number>();
  for (const e of events) {
    if (e.actorId === null) continue;
    const onOther =
      ON_OTHER_USER.has(e.kind) && e.affectedId !== null && e.affectedId !== e.actorId;
    if (onOther || e.kind === 'module_created') out.add(e.actorId);
  }
  return out;
}

function resolveAttendanceMssv(
  att: AttendanceExport,
  gradebook: GradebookExport,
  idKey: string | null,
  checks: CheckList,
): { students: RosterStudent[]; source: Roster['idSource'] } {
  const keys = Object.keys(att.rows[0]?.identity ?? {});
  const lastKey = pickKey(keys, LAST_NAME_ALIASES);
  const firstKey = pickKey(keys, FIRST_NAME_ALIASES);
  const names = (r: AttendanceRow) => ({
    first: firstKey ? (r.identity[firstKey] ?? '') : '',
    last: lastKey ? (r.identity[lastKey] ?? '') : '',
  });
  if (idKey) {
    return {
      source: 'ID_COLUMN',
      students: att.rows.flatMap((r) => {
        const mssv = (r.identity[idKey] ?? '').toUpperCase();
        if (!mssv)
          checks.add('WARN', 'ATTENDANCE_ROW_NO_ID', 'Dòng điểm danh không có MSSV (bỏ qua)', [
            `${names(r).last} ${names(r).first}`,
          ]);
        return mssv
          ? [{ mssv, lastName: names(r).last, firstName: names(r).first, attendance: r }]
          : [];
      }),
    };
  }
  checks.add(
    'WARN',
    'MISSING_ID_COLUMN',
    'File điểm danh thiếu ô mã (giảng viên không tick ID number khi xuất) — ghép MSSV theo họ tên với sổ điểm',
  );
  const gbKeys = Object.keys(gradebook.rows[0]?.identity ?? {});
  const gbId = pickKey(gbKeys, ID_NUMBER_ALIASES);
  const gbFirst = pickKey(gbKeys, FIRST_NAME_ALIASES);
  const gbLast = pickKey(gbKeys, LAST_NAME_ALIASES);
  const lookup = nameIndex(
    gradebook.rows
      .map((g) => ({
        first: gbFirst ? (g.identity[gbFirst] ?? '') : '',
        last: gbLast ? (g.identity[gbLast] ?? '') : '',
        mssv: gbId ? (g.identity[gbId] ?? '').toUpperCase() : '',
      }))
      .filter((p) => p.mssv),
  );
  const students: RosterStudent[] = [];
  for (const r of att.rows) {
    const { first, last } = names(r);
    const found = lookup(`${first} ${last}`);
    if (found.mssv)
      students.push({ mssv: found.mssv, lastName: last, firstName: first, attendance: r });
    else
      checks.add(
        'WARN',
        'NAME_MATCH_UNRESOLVED',
        'Không ghép được MSSV theo họ tên (tên trùng hoặc không có trong sổ điểm) — bỏ dòng điểm danh',
        [`${last} ${first}${found.ambiguous ? ' (tên trùng)' : ''}`],
      );
  }
  return { students, source: 'NAME_MATCH' };
}

export function internalIdMap(
  att: AttendanceExport,
  students: RosterStudent[],
  events: readonly LogEvent[],
  checks: CheckList,
): { map: Map<number, string>; source: Roster['internalIdSource'] } {
  const keys = Object.keys(att.rows[0]?.identity ?? {});
  const actorIds = new Set(events.map((e) => e.actorId).filter((x): x is number => x !== null));
  const integerColumn = (k: string) =>
    students.length > 0 && students.every((s) => /^\d+$/.test(s.attendance.identity[k] ?? ''));
  const hits = (k: string) =>
    students.filter((s) => actorIds.has(Number(s.attendance.identity[k]))).length;
  const key =
    pickKey(keys.filter(integerColumn), INTERNAL_ID_ALIASES) ??
    keys.find((k) => integerColumn(k) && hits(k) >= 0.8 * students.length) ??
    null;
  if (key) {
    return {
      source: 'ID_COLUMN',
      map: new Map(students.map((s) => [Number(s.attendance.identity[key]), s.mssv])),
    };
  }
  checks.add(
    'WARN',
    'MISSING_INTERNAL_ID',
    'File điểm danh thiếu cột Student ID (id Moodle) — ghép nhật ký theo họ tên',
  );
  const lookup = nameIndex(
    students.map((s) => ({ first: s.firstName, last: s.lastName, mssv: s.mssv })),
  );
  const map = new Map<number, string>();
  const ambiguous = new Set<string>();
  for (const e of events) {
    if (e.actorId === null || map.has(e.actorId) || !e.actorName) continue;
    const found = lookup(e.actorName);
    if (found.mssv) map.set(e.actorId, found.mssv);
    else if (found.ambiguous) ambiguous.add(e.actorName);
  }
  if (ambiguous.size) {
    checks.add(
      'WARN',
      'NAME_MATCH_AMBIGUOUS',
      'Nhật ký có tên trùng nhau — không ghép được, thao tác của các em này bị bỏ',
      [...ambiguous],
    );
  }
  return { map, source: 'NAME_MATCH' };
}

function gradebookMssv(gradebook: GradebookExport, students: RosterStudent[]): (string | null)[] {
  const keys = Object.keys(gradebook.rows[0]?.identity ?? {});
  const idKey = pickKey(keys, ID_NUMBER_ALIASES);
  if (idKey) return gradebook.rows.map((g) => (g.identity[idKey] ?? '').toUpperCase() || null);
  const first = pickKey(keys, FIRST_NAME_ALIASES);
  const last = pickKey(keys, LAST_NAME_ALIASES);
  const lookup = nameIndex(
    students.map((s) => ({ first: s.firstName, last: s.lastName, mssv: s.mssv })),
  );
  return gradebook.rows.map(
    (g) => lookup(`${first ? g.identity[first] : ''} ${last ? g.identity[last] : ''}`).mssv,
  );
}

/** Dựng danh sách sinh viên + ghép id nội bộ. `idColumn` = nhãn cột MSSV do người chạy chỉ định. */
export function resolveRoster(
  att: AttendanceExport,
  gradebook: GradebookExport,
  events: readonly LogEvent[],
  checks: CheckList,
  idColumn?: string,
): Roster {
  const keys = Object.keys(att.rows[0]?.identity ?? {});
  const idKey = idColumn ? labelKey(idColumn) : pickKey(keys, ID_NUMBER_ALIASES);
  if (idColumn && idKey && !keys.includes(idKey)) {
    throw new Error(`File điểm danh không có cột "${idColumn}".`);
  }
  const { students: all, source } = resolveAttendanceMssv(att, gradebook, idKey, checks);
  const seen = new Set<string>();
  const students = all.filter((s) => {
    if (seen.has(s.mssv)) {
      checks.add('WARN', 'DUPLICATE_STUDENT', 'MSSV lặp trong file điểm danh (giữ dòng đầu)', [
        s.mssv,
      ]);
      return false;
    }
    seen.add(s.mssv);
    return true;
  });
  const internal = internalIdMap(att, students, events, checks);
  return {
    students,
    byInternalId: internal.map,
    gradebookMssv: gradebookMssv(gradebook, students),
    idSource: source,
    internalIdSource: internal.source,
  };
}
