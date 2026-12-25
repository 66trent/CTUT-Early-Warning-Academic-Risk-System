/**
 * Khác biệt giữa bộ dữ liệu vừa đọc từ Moodle và dữ liệu ĐANG CÓ trong hệ thống của 1 lớp học phần (Phase
 * 18b — "Vừa diễn ra" ở trang Kết nối Moodle). So với DB chứ không so với file cũ: lớp từng nhập bằng
 * file của giảng viên vẫn ra đúng phần thay đổi. Chỉ đọc.
 */
import { getDataSource } from '@/db/data-source';
import { type MoodleChangeItem, type MoodleChanges } from '@/db/entities/moodle-sync-run.entity';
import { type DatasetRow, type DatasetTables } from '../teacher-files/dataset-files';

export const MAX_CHANGE_ITEMS = 50;

/** Dữ liệu đang có của 1 lớp học phần, theo khóa nghiệp vụ của bộ dữ liệu chuẩn. */
export interface CurrentSection {
  students: ReadonlySet<string>;
  sessions: ReadonlySet<string>;
  /** Mã bài → hạn nộp (ms) hoặc null. */
  activities: ReadonlyMap<string, number | null>;
  /** `mssv|ma_buoi` → ký hiệu gốc. */
  marks: ReadonlyMap<string, string>;
  /** `mssv|ma_bai|lan_thu` → lúc nộp (ms) hoặc null khi đang làm. */
  attempts: ReadonlyMap<string, number | null>;
  /** `mssv|ma_bai` → lần nộp gần nhất (ms). */
  submissions: ReadonlyMap<string, number | null>;
  /** `mssv|ma_bai` → điểm. */
  grades: ReadonlyMap<string, number>;
  /** `mssv|ngày` → tổng số sự kiện trong ngày. */
  days: ReadonlyMap<string, number>;
}

const key = (...parts: (string | undefined)[]) => parts.map((p) => p ?? '').join('|');
const time = (iso: string | undefined): number | null => (iso ? Date.parse(iso) : null);
const iso = (ms: number | null | undefined): string | null =>
  ms === null || ms === undefined ? null : new Date(ms).toISOString();

/** Bài có lúc nộp mới (chưa có, hoặc nộp lại sau) — dùng cho cả nộp bài và lượt trắc nghiệm. */
function compareTimes(
  rows: readonly DatasetRow[],
  current: ReadonlyMap<string, number | null>,
  read: (r: DatasetRow) => { id: string; at: number | null },
  item: (r: DatasetRow, before: number | null, after: number | null) => MoodleChangeItem,
): MoodleChangeItem[] {
  return rows.flatMap((r) => {
    const { id, at } = read(r);
    const known = current.has(id);
    const before = current.get(id) ?? null;
    return known && before === at ? [] : [item(r, before, at)];
  });
}

/** So 2 bên — hàm thuần. */
export function diffSection(tables: DatasetTables, current: CurrentSection): MoodleChanges {
  const names = new Map(tables.bai.map((b) => [b.ma_bai ?? '', b.ten_bai ?? '']));
  const starts = new Map(tables['buoi-hoc'].map((b) => [b.ma_buoi ?? '', b.bat_dau ?? '']));
  const nameOf = (r: DatasetRow) => names.get(r.ma_bai ?? '') ?? r.ma_bai ?? '';

  const attendance = tables['diem-danh-buoi'].flatMap((r): MoodleChangeItem[] => {
    const before = current.marks.get(key(r.mssv, r.ma_buoi)) ?? null;
    if (before === (r.ky_hieu ?? null)) return [];
    return [
      {
        studentId: r.mssv ?? '',
        kind: 'ATTENDANCE',
        target: starts.get(r.ma_buoi ?? '') ?? '',
        before,
        after: r.ky_hieu ?? null,
      },
    ];
  });
  const submissions = compareTimes(
    tables['nop-bai'].filter((r) => r.sua_lan_cuoi || r.nop_lan_dau),
    current.submissions,
    (r) => ({ id: key(r.mssv, r.ma_bai), at: time(r.sua_lan_cuoi || r.nop_lan_dau) }),
    (r, before, after) => ({
      studentId: r.mssv ?? '',
      kind: 'SUBMISSION',
      target: nameOf(r),
      before: iso(before),
      after: iso(after),
    }),
  );
  const attempts = compareTimes(
    tables['luot-trac-nghiem'],
    current.attempts,
    (r) => ({ id: key(r.mssv, r.ma_bai, r.lan_thu), at: time(r.nop_luc) }),
    (r, before, after) => ({
      studentId: r.mssv ?? '',
      kind: 'ATTEMPT',
      target: nameOf(r),
      before: iso(before),
      after: iso(after),
    }),
  );
  const grades = tables['diem-bai'].flatMap((r): MoodleChangeItem[] => {
    const before = current.grades.get(key(r.mssv, r.ma_bai));
    const after = Number(r.diem);
    if (before !== undefined && Math.abs(before - after) < 1e-6) return [];
    return [
      {
        studentId: r.mssv ?? '',
        kind: 'GRADE',
        target: nameOf(r),
        before: before === undefined ? null : String(before),
        after: r.diem ?? null,
      },
    ];
  });
  const first =
    current.students.size === 0 && current.sessions.size === 0 && current.activities.size === 0;
  const count = (rows: readonly DatasetRow[], has: (r: DatasetRow) => boolean) =>
    rows.filter((r) => !has(r)).length;
  return {
    first,
    attendance: attendance.length,
    submissions: submissions.length,
    attempts: attempts.length,
    grades: grades.length,
    newStudents: count(tables['ghi-danh'], (r) => current.students.has(r.mssv ?? '')),
    newSessions: count(tables['buoi-hoc'], (r) => current.sessions.has(r.ma_buoi ?? '')),
    newActivities: count(tables.bai, (r) => current.activities.has(r.ma_bai ?? '')),
    dueChanged: tables.bai.filter((r) => {
      const id = r.ma_bai ?? '';
      return current.activities.has(id) && current.activities.get(id) !== time(r.han_nop);
    }).length,
    accessDays: count(
      tables['truy-cap-ngay'],
      (r) => current.days.get(key(r.mssv, r.ngay)) === Number(r.tong_su_kien),
    ),
    // Lần đầu có dữ liệu: mọi dòng đều "mới", liệt kê từng em không nói lên điều gì.
    items: first
      ? []
      : [...attendance, ...submissions, ...grades, ...attempts].slice(0, MAX_CHANGE_ITEMS),
  };
}

const ms = (d: Date | string | null) => (d === null ? null : new Date(d).getTime());

export async function loadCurrentSection(
  termId: string,
  sectionCode: string,
): Promise<CurrentSection> {
  const ds = await getDataSource();
  const q = <T>(sql: string) => ds.query<T[]>(sql, [termId, sectionCode]);
  const mine = `JOIN enrollments e ON e.enrollment_id = x.enrollment_id
     WHERE e.term_id = $1 AND e.section_code = $2`;
  const [students, sessions, activities, marks, attempts, submissions, grades, days] = [
    await q<{ id: string }>(
      `SELECT student_id AS id FROM enrollments WHERE term_id = $1 AND section_code = $2`,
    ),
    await q<{ id: string }>(
      `SELECT session_key AS id FROM class_sessions WHERE term_id = $1 AND section_code = $2`,
    ),
    await q<{ id: string; due: Date | null }>(
      `SELECT activity_key AS id, due_at AS due FROM lms_activities WHERE term_id = $1 AND section_code = $2`,
    ),
    await q<{ sv: string; k: string; v: string }>(
      `SELECT e.student_id AS sv, s.session_key AS k, x.raw_acronym AS v
       FROM session_attendances x JOIN class_sessions s ON s.id = x.session_id ${mine}`,
    ),
    await q<{ sv: string; k: string; n: number; v: Date | null }>(
      `SELECT e.student_id AS sv, a.activity_key AS k, x.attempt_number AS n, x.submitted_at AS v
       FROM lms_quiz_attempts x JOIN lms_activities a ON a.id = x.activity_id ${mine}`,
    ),
    await q<{ sv: string; k: string; v: Date | null }>(
      `SELECT e.student_id AS sv, a.activity_key AS k, x.submitted_at AS v
       FROM lms_assignment_submissions x JOIN lms_activities a ON a.id = x.activity_id ${mine}`,
    ),
    await q<{ sv: string; k: string; v: number }>(
      `SELECT e.student_id AS sv, a.activity_key AS k, x.score AS v
       FROM lms_grades x JOIN lms_activities a ON a.id = x.activity_id ${mine}`,
    ),
    await q<{ sv: string; k: string; v: number }>(
      `SELECT e.student_id AS sv, to_char(x.activity_date, 'YYYY-MM-DD') AS k, x.total_events AS v
       FROM daily_activities x ${mine}`,
    ),
  ];
  return {
    students: new Set(students.map((r) => r.id)),
    sessions: new Set(sessions.map((r) => r.id)),
    activities: new Map(activities.map((r) => [r.id, ms(r.due)])),
    marks: new Map(marks.map((r) => [key(r.sv, r.k), r.v])),
    attempts: new Map(attempts.map((r) => [key(r.sv, r.k, String(r.n)), ms(r.v)])),
    submissions: new Map(submissions.map((r) => [key(r.sv, r.k), ms(r.v)])),
    grades: new Map(grades.map((r) => [key(r.sv, r.k), r.v])),
    days: new Map(days.map((r) => [key(r.sv, r.k), r.v])),
  };
}

export async function computeMoodleChanges(
  termId: string,
  sectionCode: string,
  tables: DatasetTables,
): Promise<MoodleChanges> {
  return diffSection(tables, await loadCurrentSection(termId, sectionCode));
}
