import { type DatasetTables } from '@/modules/data-import/teacher-files/dataset-files';

/**
 * Phép tính ĐỘC LẬP các luật lõi (docs/rules/08) — đọc thẳng bộ dữ liệu chuẩn (các file
 * CSV dạng bảng), KHÔNG dùng code của rule-engine / tầng nạp. Dùng để đối chiếu kết quả lệnh chạy
 * lại trên bản diễn tập (Phase 17, người dùng chọn 2026-12-21): lỗi ở tầng nạp DB (ghép nhóm, ghi
 * danh muộn, hạn, buổi / bài nghi lỗi) sẽ làm 2 bên lệch nhau.
 *
 * Chỉ phủ trường hợp của bản diễn tập và ngưỡng mặc định: buổi cả lớp hoặc theo nhóm, không lúc
 * tạo buổi, không hạn riêng / gia hạn, mọi bài có hạn, không em rút học phần. Luật: ATT-01, ATT-04,
 * ATT-05, LMS-05, LMS-06.
 */

const HOUR = 3600 * 1000;
const at = (s: string | undefined) => (s ? new Date(s) : null);

export interface OracleHit {
  studentId: string;
  ruleCode: string;
  severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
  /** Số liệu để so lý do (ATT-01: "V/T"). */
  detail: string;
}

interface Student {
  id: string;
  enrolledAt: Date | null;
  groups: Set<string>;
}

function students(t: DatasetTables, asOf: Date): Student[] {
  const groups = new Map<string, Set<string>>();
  for (const r of t.nhom) {
    if (!r.mssv) continue;
    const set = groups.get(r.mssv) ?? new Set<string>();
    set.add(r.ma_nhom ?? '');
    groups.set(r.mssv, set);
  }
  return t['ghi-danh']
    .map((r) => ({
      id: r.mssv ?? '',
      enrolledAt: at(r.ghi_danh_luc),
      groups: groups.get(r.mssv ?? '') ?? new Set<string>(),
    }))
    .filter((s) => !s.enrolledAt || s.enrolledAt <= asOf);
}

/** `ap_dung` trống = cả lớp; `nhom:<mã>` = nhóm. */
const appliesTo = (apDung: string | undefined, s: Student) =>
  !apDung || (apDung.startsWith('nhom:') && s.groups.has(apDung.slice(5)));

/** Ký hiệu gốc → P/L/E/A theo bảng ghép (bản diễn tập: ký hiệu = trạng thái). */
function markOf(t: DatasetTables, symbol: string): string {
  const row = t['ky-hieu-diem-danh'].find((r) => r.ky_hieu === symbol);
  return row?.trang_thai || symbol;
}

function attendanceHits(t: DatasetTables, asOf: Date, all: Student[]): OracleHit[] {
  const sessions = t['buoi-hoc'].map((r) => ({
    key: r.ma_buoi ?? '',
    start: at(r.bat_dau) as Date,
    group: r.ma_nhom ?? '',
  }));
  // Dấu nhìn thấy tại mốc: buổi đã học và lúc ghi ≤ mốc.
  const marks = new Map<string, Map<string, string>>();
  for (const r of t['diem-danh-buoi']) {
    const s = sessions.find((x) => x.key === r.ma_buoi);
    if (!s || s.start > asOf || (at(r.ghi_luc) ?? s.start) > asOf) continue;
    const own = marks.get(r.mssv ?? '') ?? new Map<string, string>();
    own.set(s.key, markOf(t, r.ky_hieu ?? ''));
    marks.set(r.mssv ?? '', own);
  }
  const state = (key: string, start: Date) => {
    if (start > asOf) return 'UPCOMING';
    const seen = [...marks.values()].map((m) => m.get(key)).filter((m) => m !== undefined);
    if (seen.length === 0)
      return start.getTime() + 48 * HOUR <= asOf.getTime() ? 'UNTAKEN' : 'PENDING';
    return seen.some((m) => m === 'P' || m === 'L') ? 'TAKEN' : 'SUSPECT';
  };
  const hits: OracleHit[] = [];
  for (const s of all) {
    const mine = sessions
      .filter(
        (x) => (!x.group || s.groups.has(x.group)) && (!s.enrolledAt || x.start >= s.enrolledAt),
      )
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .map((x) => ({ ...x, state: state(x.key, x.start) }));
    const past = mine.filter(
      (x) => x.state !== 'UPCOMING' && x.start.getTime() + 48 * HOUR <= asOf.getTime(),
    );
    const broken = past.filter((x) => x.state === 'UNTAKEN' || x.state === 'SUSPECT').length;
    if (past.length > 0 && broken * 100 > 30 * past.length) continue; // STALE
    const total = mine.length; // gồm cả buổi bỏ sót, buổi nghi lỗi
    const held = mine
      .filter((x) => x.state === 'TAKEN' && marks.get(s.id)?.has(x.key))
      .map((x) => marks.get(s.id)?.get(x.key) ?? '');
    if (held.length === 0 || total === 0) continue; // MISSING
    const absent = held.filter((m) => m === 'A' || m === 'E').length;
    const att01 =
      absent * 100 > 20 * total
        ? 'CRITICAL'
        : absent * 100 >= 15 * total
          ? 'HIGH'
          : absent * 100 >= 10 * total
            ? 'MEDIUM'
            : null;
    if (att01)
      hits.push({
        studentId: s.id,
        ruleCode: 'ATT-01',
        severity: att01,
        detail: `${absent}/${total}`,
      });
    let streak = 0;
    for (let i = held.length - 1; i >= 0 && (held[i] === 'A' || held[i] === 'E'); i -= 1)
      streak += 1;
    if (streak >= 2) {
      hits.push({
        studentId: s.id,
        ruleCode: 'ATT-04',
        severity: streak >= 3 ? 'HIGH' : 'MEDIUM',
        detail: `${streak}`,
      });
    }
    const h = held.length;
    const left = mine.filter((x) => x.state === 'UPCOMING' || x.state === 'PENDING').length;
    const paceExceeds = absent * (h + left) * 100 > 20 * total * h;
    if (h >= 5 && absent * 100 <= 20 * total && absent >= 2 && paceExceeds) {
      hits.push({
        studentId: s.id,
        ruleCode: 'ATT-05',
        severity: 'HIGH',
        detail: `${absent}/${h}`,
      });
    }
  }
  return hits;
}

function lmsHits(t: DatasetTables, asOf: Date, all: Student[]): OracleHit[] {
  const submitted = new Set<string>();
  for (const r of t['nop-bai']) {
    const first = at(r.nop_lan_dau || r.sua_lan_cuoi);
    if (first && first <= asOf) submitted.add(`${r.mssv}|${r.ma_bai}`);
  }
  for (const r of t['luot-trac-nghiem']) {
    const done = at(r.nop_luc);
    if (done && done <= asOf) submitted.add(`${r.mssv}|${r.ma_bai}`);
  }
  const activities = t.bai.map((r) => ({
    key: r.ma_bai ?? '',
    due: at(r.han_nop),
    apDung: r.ap_dung,
  }));
  if (activities.some((a) => !a.due)) throw new Error('Phép tính độc lập chỉ hỗ trợ bài có hạn.');
  // Bài nghi lỗi: đã đến hạn mà không em nào thuộc đối tượng nộp tại mốc.
  const suspect = new Set(
    activities
      .filter((a) => (a.due as Date) <= asOf)
      .filter((a) => {
        const audience = all.filter((s) => appliesTo(a.apDung, s));
        return audience.length > 0 && !audience.some((s) => submitted.has(`${s.id}|${a.key}`));
      })
      .map((a) => a.key),
  );
  const planned = Number(t['lop-hoc-phan'][0]?.so_bai_ca_ky || activities.length);
  if (planned < 2) return [];
  const hits: OracleHit[] = [];
  for (const s of all) {
    const due = activities
      .filter((a) => appliesTo(a.apDung, s))
      .filter((a) => !(s.enrolledAt && (a.due as Date) < s.enrolledAt))
      .filter((a) => (a.due as Date) <= asOf && !suspect.has(a.key))
      .sort(
        (a, b) =>
          (a.due as Date).getTime() - (b.due as Date).getTime() || a.key.localeCompare(b.key),
      );
    if (due.length < 2) continue; // MISSING
    const missed = due.filter((a) => !submitted.has(`${s.id}|${a.key}`));
    const b = missed.length;
    const d = due.length;
    const lms05 =
      b >= 3 && b * 100 >= 40 * d ? 'HIGH' : b >= 2 && b * 100 >= 20 * d ? 'MEDIUM' : null;
    if (lms05)
      hits.push({ studentId: s.id, ruleCode: 'LMS-05', severity: lms05, detail: `${b}/${d}` });
    let streak = 0;
    for (let i = due.length - 1; i >= 0 && !submitted.has(`${s.id}|${due[i]?.key}`); i -= 1)
      streak += 1;
    if (streak >= 2) {
      hits.push({
        studentId: s.id,
        ruleCode: 'LMS-06',
        severity: streak >= 3 ? 'HIGH' : 'MEDIUM',
        detail: `${streak}`,
      });
    }
  }
  return hits;
}

/** Dấu hiệu ATT-01/04/05, LMS-05/06 của mọi em tại mốc `asOf`, tính thẳng từ bộ dữ liệu chuẩn. */
export function oracleHits(t: DatasetTables, asOf: Date): OracleHit[] {
  const all = students(t, asOf);
  return [...attendanceHits(t, asOf, all), ...lmsHits(t, asOf, all)];
}

export const ORACLE_RULES = ['ATT-01', 'ATT-04', 'ATT-05', 'LMS-05', 'LMS-06'] as const;
