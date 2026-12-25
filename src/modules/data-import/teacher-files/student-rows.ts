/**
 * Phần theo sinh viên của bộ dữ liệu chuẩn: điểm danh từng buổi, lượt trắc nghiệm, nộp bài, điểm,
 * mở tài liệu, truy cập theo ngày, ghi danh, nhóm. Hàm thuần trên dữ liệu đã đọc.
 */
import type { AttendanceExport } from './attendance';
import type { CourseBackup } from './backup';
import { CheckList } from './checks';
import { type DatasetRow, formatNumber } from './dataset-files';
import type { GradebookExport } from './gradebook';
import { normalizeName } from './keys';
import type { LogEvent } from './logs';
import { GROUPS_ALIASES, pickKey, type Roster } from './roster';
import type { ActivityInfo, GroupInfo, ResourceInfo, SessionInfo } from './structure';
import { vnDate, vnIso } from './time';

/** Thao tác học (docs/rules/08, người dùng chốt 2026-12-19): tài liệu / đường dẫn, trắc nghiệm, bài, diễn đàn. */
export const LEARNING_MODULES = new Set([
  'resource',
  'url',
  'page',
  'folder',
  'book',
  'imscp',
  'quiz',
  'assign',
  'forum',
]);
/** Tự điểm danh được tính vào buổi nếu bấm trong [bắt đầu − max(mở sớm, 15 phút), kết thúc]. */
const SELF_MARK_GRACE = 15 * 60;

export interface StudentContext {
  section: string;
  backup: CourseBackup;
  roster: Roster;
  events: LogEvent[];
  groups: GroupInfo[];
  sessions: SessionInfo[];
  activities: ActivityInfo[];
  resources: ResourceInfo[];
  checks: CheckList;
}

const mssvOf = (ctx: StudentContext, id: number | null) =>
  id === null ? undefined : ctx.roster.byInternalId.get(id);

/** Nhóm hiện tại: cột Nhóm của file điểm danh nếu có, không thì cộng dồn nhật ký thêm / bỏ nhóm. */
export function membership(ctx: StudentContext, att: AttendanceExport): Map<string, Set<number>> {
  const fromLog = new Map<string, Set<number>>();
  for (const e of ctx.events) {
    const mssv = mssvOf(ctx, e.affectedId);
    if (!mssv || e.groupId === null) continue;
    const set = fromLog.get(mssv) ?? new Set<number>();
    if (e.kind === 'group_added') set.add(e.groupId);
    if (e.kind === 'group_removed') set.delete(e.groupId);
    fromLog.set(mssv, set);
  }
  const key = pickKey(Object.keys(att.rows[0]?.identity ?? {}), GROUPS_ALIASES);
  if (!key) return fromLog;
  const byName = new Map(ctx.groups.map((g) => [normalizeName(g.name), g.id]));
  const fromFile = new Map<string, Set<number>>();
  for (const s of ctx.roster.students) {
    const names = (s.attendance.identity[key] ?? '')
      .split(',')
      .map((n) => normalizeName(n))
      .filter(Boolean);
    fromFile.set(
      s.mssv,
      new Set(names.map((n) => byName.get(n)).filter((x): x is number => x !== undefined)),
    );
    const logSet = fromLog.get(s.mssv) ?? new Set<number>();
    const fileSet = fromFile.get(s.mssv) ?? new Set<number>();
    if (fromLog.size && [...fileSet].sort().join() !== [...logSet].sort().join()) {
      ctx.checks.add(
        'WARN',
        'GROUP_MISMATCH',
        'Nhóm trong file điểm danh khác nhật ký thêm / bỏ nhóm — dùng file điểm danh (danh sách hiện tại)',
        [s.mssv],
      );
    }
  }
  return fromFile;
}

export function groupRows(ctx: StudentContext, members: Map<string, Set<number>>): DatasetRow[] {
  const rows: DatasetRow[] = [];
  for (const g of ctx.groups) {
    const who = ctx.roster.students.filter((s) => members.get(s.mssv)?.has(g.id));
    if (!who.length)
      rows.push({ ma_lop_hoc_phan: ctx.section, ma_nhom: g.key, ten_nhom: g.name, mssv: '' });
    for (const s of who)
      rows.push({ ma_lop_hoc_phan: ctx.section, ma_nhom: g.key, ten_nhom: g.name, mssv: s.mssv });
  }
  return rows;
}

export function enrolmentRows(
  ctx: StudentContext,
  fallback: ReadonlyMap<string, number> = new Map(),
): {
  rows: DatasetRow[];
  enrolledAt: Map<string, number>;
} {
  const enrolledAt = new Map<string, number>(fallback);
  for (const e of ctx.events) {
    const mssv = e.kind === 'enrolled' ? mssvOf(ctx, e.affectedId) : undefined;
    if (mssv) enrolledAt.set(mssv, e.t);
  }
  const rows = ctx.roster.students.map((s) => {
    const t = enrolledAt.get(s.mssv);
    return { ma_lop_hoc_phan: ctx.section, mssv: s.mssv, ghi_danh_luc: t ? vnIso(t) : '' };
  });
  const first = ctx.sessions[0]?.start;
  const late = first ? [...enrolledAt.values()].filter((t) => t > first).length : 0;
  if (late > 0 && late >= 0.5 * ctx.roster.students.length) {
    ctx.checks.add(
      'WARN',
      'ENROL_LATE_BULK',
      'Phần lớn sinh viên được ghi danh SAU buổi đầu — các buổi trước ngày ghi danh sẽ không tính cho các em (hỏi giảng viên có thêm lớp vào khóa muộn không)',
      [`${late}/${ctx.roster.students.length} em`],
    );
  }
  return { rows, enrolledAt };
}

/** Buổi của 1 lần tự điểm danh: trong cửa sổ buổi, đúng nhóm, gần giờ bắt đầu nhất. */
function sessionOfSelfMark(t: number, groups: Set<number>, sessions: readonly SessionInfo[]) {
  const candidates = sessions.filter(
    (s) =>
      t >= s.start - Math.max(s.earlySeconds, SELF_MARK_GRACE) &&
      t <= s.end &&
      (s.groupId === 0 || groups.has(s.groupId)),
  );
  candidates.sort((a, b) => Math.abs(t - a.start) - Math.abs(t - b.start));
  return candidates[0];
}

export function selfMarks(
  ctx: StudentContext,
  members: Map<string, Set<number>>,
): Map<string, number> {
  const out = new Map<string, number>();
  let orphan = 0;
  for (const e of ctx.events) {
    const mssv = e.kind === 'attendance_self' ? mssvOf(ctx, e.actorId) : undefined;
    if (!mssv) continue;
    const s = sessionOfSelfMark(e.t, members.get(mssv) ?? new Set(), ctx.sessions);
    if (s) out.set(`${mssv}|${s.key}`, e.t);
    else orphan += 1;
  }
  if (orphan)
    ctx.checks.add(
      'WARN',
      'SELF_MARK_NO_SESSION',
      'Lượt tự điểm danh trong nhật ký không rơi vào buổi nào (bỏ qua)',
      [`${orphan} lượt`],
    );
  return out;
}

/**
 * File điểm danh mặc định chỉ có buổi đã điểm danh. Buổi chưa học thiếu cột là bình thường;
 * buổi ĐÃ học mà thiếu cột, hoặc cột không khớp buổi nào, mới cần xem.
 */
function checkSessionCount(
  columns: readonly (SessionInfo | null)[],
  sessions: readonly SessionInfo[],
  exportedAt: number | null,
  checks: CheckList,
): void {
  const missing = sessions.filter((s) => !columns.includes(s));
  const held = missing.filter((s) => exportedAt === null || s.end <= exportedAt);
  const unmatched = columns.filter((s) => !s).length;
  if (held.length || unmatched)
    checks.add(
      'WARN',
      'SESSION_COUNT_MISMATCH',
      'Số buổi trong file điểm danh khác sao lưu — ghép theo giờ ở tiêu đề cột',
      [
        `File ${columns.length} buổi, sao lưu ${sessions.length} buổi; ${unmatched} cột không ghép được`,
        ...held.map((s) => `Buổi đã học nhưng không có trong file điểm danh: ${vnIso(s.start)}`),
      ],
    );
  if (missing.length > held.length)
    checks.add(
      'INFO',
      'SESSIONS_NOT_HELD_YET',
      'Buổi chưa học lúc tải file — chưa có điểm danh là bình thường',
      [`${missing.length - held.length} buổi`],
    );
}

/** Cột buổi của file → buổi trong sao lưu: theo thứ tự nếu đủ cột, không thì theo giờ ở tiêu đề. */
export function mapSessionColumns(
  att: AttendanceExport,
  sessions: readonly SessionInfo[],
  checks: CheckList,
  exportedAt: number | null = null,
): (SessionInfo | null)[] {
  if (att.sessionHeaders.length === sessions.length) {
    const mismatch = att.sessionStarts.filter(
      (t, i) => t !== null && Math.abs(t - (sessions[i]?.start ?? 0)) > 60,
    ).length;
    if (mismatch)
      checks.add(
        'WARN',
        'SESSION_HEADER_MISMATCH',
        'Giờ ở tiêu đề cột buổi của file điểm danh khác giờ buổi trong sao lưu (ghép theo thứ tự)',
        [`${mismatch} cột`],
      );
    return [...sessions];
  }
  if (att.sessionStarts.every((t) => t !== null)) {
    const out = att.sessionStarts.map(
      (t) => sessions.find((s) => Math.abs(s.start - (t ?? 0)) <= 60) ?? null,
    );
    checkSessionCount(out, sessions, exportedAt, checks);
    return out;
  }
  checks.add(
    'ERROR',
    'SESSION_COUNT_MISMATCH',
    'Số buổi trong file điểm danh khác sao lưu và không đọc được giờ ở tiêu đề — không ghép được điểm danh',
    [`File ${att.sessionHeaders.length} buổi, sao lưu ${sessions.length} buổi`],
  );
  return att.sessionHeaders.map(() => null);
}

export function attendanceRows(
  ctx: StudentContext,
  columns: readonly (SessionInfo | null)[],
  marks: Map<string, number>,
): DatasetRow[] {
  const rows: DatasetRow[] = [];
  const notes = new Map<string, number>();
  for (const s of ctx.roster.students) {
    s.attendance.cells.forEach((cell, i) => {
      const session = columns[i];
      if (cell.note)
        notes.set(
          cell.note.replace(/\d/g, '#'),
          (notes.get(cell.note.replace(/\d/g, '#')) ?? 0) + 1,
        );
      if (!session || !cell.acronym) return;
      const t = marks.get(`${s.mssv}|${session.key}`);
      rows.push({
        ma_lop_hoc_phan: ctx.section,
        mssv: s.mssv,
        ma_buoi: session.key,
        ky_hieu: cell.acronym,
        ghi_luc: t ? vnIso(t) : '',
        tu_bam: t ? '1' : '0',
      });
    });
  }
  if (notes.size) {
    ctx.checks.add(
      'INFO',
      'ATTENDANCE_NOTES',
      'Ô điểm danh có chữ nhưng không phải trạng thái (thường là buổi trước khi em ghi danh) — không tạo dòng',
      [...notes].map(([n, c]) => `"${n}": ${c} ô`),
    );
  }
  return rows;
}

const activityByCmid = (ctx: StudentContext) => new Map(ctx.activities.map((a) => [a.cmid, a]));

export function quizAttemptRows(ctx: StudentContext): DatasetRow[] {
  const quizzes = activityByCmid(ctx);
  const attempts = new Map<
    number,
    { mssv: string; cmid: number; start?: number; submit?: number }
  >();
  for (const e of ctx.events) {
    if (
      (e.kind !== 'quiz_started' && e.kind !== 'quiz_submitted') ||
      e.attemptId === null ||
      e.cmid === null
    )
      continue;
    const mssv = mssvOf(ctx, e.actorId);
    if (!mssv || quizzes.get(e.cmid)?.type !== 'QUIZ') continue;
    const a = attempts.get(e.attemptId) ?? { mssv, cmid: e.cmid };
    if (e.kind === 'quiz_started') a.start = e.t;
    else a.submit = e.t;
    attempts.set(e.attemptId, a);
  }
  const noStart = [...attempts.values()].filter((a) => a.start === undefined).length;
  if (noStart)
    ctx.checks.add(
      'WARN',
      'QUIZ_ATTEMPT_NO_START',
      'Lượt trắc nghiệm có lúc nộp nhưng thiếu lúc bắt đầu trong nhật ký (nhật ký bị cắt?) — bỏ lượt',
      [`${noStart} lượt`],
    );
  const groups = new Map<string, { start: number; submit?: number }[]>();
  for (const a of attempts.values()) {
    if (a.start === undefined) continue;
    const k = `${a.mssv}|${a.cmid}`;
    groups.set(k, [...(groups.get(k) ?? []), { start: a.start, submit: a.submit }]);
  }
  const rows: DatasetRow[] = [];
  for (const [k, list] of groups) {
    const [mssv = '', cmid = ''] = k.split('|');
    list
      .sort((x, y) => x.start - y.start)
      .slice(0, 100)
      .forEach((a, i) => {
        rows.push({
          ma_lop_hoc_phan: ctx.section,
          mssv,
          ma_bai: quizzes.get(Number(cmid))?.key ?? '',
          lan_thu: String(i + 1),
          bat_dau: vnIso(a.start),
          nop_luc: a.submit ? vnIso(a.submit) : '',
        });
      });
  }
  return rows;
}

export function submissionRows(ctx: StudentContext): DatasetRow[] {
  const assigns = activityByCmid(ctx);
  const seen = new Map<string, { first: number; last: number }>();
  for (const e of ctx.events) {
    if (
      e.kind !== 'assign_submitted' ||
      e.cmid === null ||
      assigns.get(e.cmid)?.type !== 'ASSIGNMENT'
    )
      continue;
    const mssv = mssvOf(ctx, e.actorId);
    if (!mssv) continue;
    const k = `${mssv}|${e.cmid}`;
    const cur = seen.get(k);
    seen.set(k, { first: cur?.first ?? e.t, last: e.t });
  }
  return [...seen].map(([k, v]) => {
    const [mssv = '', cmid = ''] = k.split('|');
    return {
      ma_lop_hoc_phan: ctx.section,
      mssv,
      ma_bai: assigns.get(Number(cmid))?.key ?? '',
      nop_lan_dau: vnIso(v.first),
      sua_lan_cuoi: vnIso(v.last),
    };
  });
}

export function extensionChecks(ctx: StudentContext): void {
  const byCmid = activityByCmid(ctx);
  for (const e of ctx.events) {
    if (e.kind !== 'extension') continue;
    const mssv = mssvOf(ctx, e.affectedId) ?? `id Moodle ${e.affectedId ?? '?'}`;
    const name =
      (e.cmid !== null && byCmid.get(e.cmid)?.module.name) || `bài cmid ${e.cmid ?? '?'}`;
    ctx.checks.add(
      'WARN',
      'EXTENSION_GRANTED',
      'Có gia hạn cá nhân — nhật ký không ghi hạn mới nên KHÔNG ghi hạn riêng; nộp sau hạn chung sẽ bị tính trễ (hỏi giảng viên hạn mới rồi thêm tay vào han-rieng.csv)',
      [`${mssv} – ${name} (cấp lúc ${vnIso(e.t)})`],
    );
  }
}

/** Hạn riêng theo nhóm; web service có thêm hạn riêng / gia hạn cá nhân và lúc đặt. */
export function dueOverrideRows(ctx: StudentContext): DatasetRow[] {
  const setAt = (t: number | undefined) => (t ? vnIso(t) : '');
  return ctx.activities.flatMap((a) => {
    const base = { ma_lop_hoc_phan: ctx.section, ma_bai: a.key };
    const byGroup = a.module.groupOverrides.flatMap((o) => {
      const g = ctx.groups.find((x) => x.id === o.groupId);
      return g
        ? [{ ...base, han_nop: vnIso(o.due), ma_nhom: g.key, mssv: '', dat_luc: setAt(o.setAt) }]
        : [];
    });
    // 1 em có cả hạn riêng lẫn gia hạn → hạn muộn hơn.
    const personal = new Map<string, { due: number; setAt?: number }>();
    for (const o of a.module.userOverrides ?? []) {
      const mssv = mssvOf(ctx, o.userId);
      if (mssv && o.due > (personal.get(mssv)?.due ?? 0)) personal.set(mssv, o);
    }
    const byStudent = [...personal].map(([mssv, o]) => ({
      ...base,
      han_nop: vnIso(o.due),
      ma_nhom: '',
      mssv,
      dat_luc: setAt(o.setAt),
    }));
    return [...byGroup, ...byStudent];
  });
}

/** Lúc chấm: nộp bài = lần chấm cuối trong nhật ký; trắc nghiệm = lần nộp lượt cuối của em. */
function gradedTimes(ctx: StudentContext) {
  const graded = new Map<string, number>();
  for (const e of ctx.events) {
    const mssv = mssvOf(
      ctx,
      e.kind === 'user_graded' ? e.affectedId : e.kind === 'quiz_submitted' ? e.actorId : null,
    );
    if (!mssv) continue;
    if (e.kind === 'user_graded' && e.gradeItemId !== null)
      graded.set(`${mssv}|item${e.gradeItemId}`, e.t);
    if (e.kind === 'quiz_submitted' && e.cmid !== null) graded.set(`${mssv}|cm${e.cmid}`, e.t);
  }
  return graded;
}

/** Cột điểm của sổ điểm → hoạt động: ghép theo tên (giữ thứ tự khi trùng tên). */
export function mapGradeColumns(
  ctx: StudentContext,
  gradebook: GradebookExport,
): Map<number, ActivityInfo> {
  const byName = new Map<string, ActivityInfo[]>();
  const ordered = [...ctx.activities].sort((a, b) => {
    const ia = ctx.backup.gradeItems.findIndex((g) => g.id === a.gradeItemId);
    const ib = ctx.backup.gradeItems.findIndex((g) => g.id === b.gradeItemId);
    return ia - ib;
  });
  for (const a of ordered) {
    if (a.gradeItemId === null) continue;
    const k = normalizeName(a.module.name);
    byName.set(k, [...(byName.get(k) ?? []), a]);
  }
  const out = new Map<number, ActivityInfo>();
  for (const col of gradebook.columns) {
    const queue = byName.get(normalizeName(col.itemName));
    const a = queue?.shift();
    if (a) out.set(col.index, a);
  }
  const unmatched = [...byName.values()].flat();
  if (unmatched.length) {
    ctx.checks.add(
      'WARN',
      'GRADE_COLUMN_MISSING',
      'Bài có cột điểm trong sao lưu nhưng không thấy trong sổ điểm (cột bị ẩn khi xuất?) — không có điểm',
      unmatched.map((a) => a.module.name),
    );
  }
  return out;
}

export interface GradeCell {
  mssv: string;
  activity: ActivityInfo;
  score: number;
}

/** Ô điểm → dòng `diem-bai` (kiểm khoảng điểm, lấy lúc chấm từ nhật ký). */
export function gradeCellRows(ctx: StudentContext, cells: readonly GradeCell[]): DatasetRow[] {
  const graded = gradedTimes(ctx);
  return cells.flatMap(({ mssv, activity: a, score }) => {
    if (score < 0 || (a.maxScore !== null && score > a.maxScore)) {
      ctx.checks.add('WARN', 'GRADE_OUT_OF_RANGE', 'Điểm âm hoặc vượt điểm tối đa — bỏ ô', [
        `${mssv} – ${a.module.name}: ${score}`,
      ]);
      return [];
    }
    const t =
      a.type === 'QUIZ'
        ? graded.get(`${mssv}|cm${a.cmid}`)
        : graded.get(`${mssv}|item${a.gradeItemId ?? ''}`);
    return [
      {
        ma_lop_hoc_phan: ctx.section,
        mssv,
        ma_bai: a.key,
        diem: formatNumber(score),
        diem_toi_da: a.maxScore !== null ? formatNumber(a.maxScore) : '',
        cham_luc: t ? vnIso(t) : '',
      },
    ];
  });
}

export function gradeRows(ctx: StudentContext, gradebook: GradebookExport): DatasetRow[] {
  const columns = mapGradeColumns(ctx, gradebook);
  const cells = gradebook.rows.flatMap((g, i): GradeCell[] => {
    const mssv = ctx.roster.gradebookMssv[i];
    if (!mssv) return [];
    return [...columns].flatMap(([index, activity]) => {
      const score = g.values[index];
      return score === null || score === undefined ? [] : [{ mssv, activity, score }];
    });
  });
  return gradeCellRows(ctx, cells);
}

export function resourceViewRows(ctx: StudentContext): DatasetRow[] {
  const resources = new Map(ctx.resources.map((r) => [r.cmid, r]));
  const first = new Map<string, number>();
  for (const e of ctx.events) {
    if (e.kind !== 'module_viewed' || e.cmid === null || !resources.has(e.cmid)) continue;
    const mssv = mssvOf(ctx, e.actorId);
    const k = `${mssv}|${e.cmid}`;
    if (mssv && !first.has(k)) first.set(k, e.t);
  }
  return [...first].map(([k, t]) => {
    const [mssv = '', cmid = ''] = k.split('|');
    return {
      ma_lop_hoc_phan: ctx.section,
      mssv,
      ma_tai_lieu: resources.get(Number(cmid))?.key ?? '',
      mo_lan_dau: vnIso(t),
    };
  });
}

type DayCount = {
  learn: number;
  views: number;
  att: number;
  total: number;
  firstLearn?: number;
  lastLearn?: number;
};

/** Loại thao tác của 1 sự kiện của sinh viên (docs/rules/08 "Thao tác học"). */
export function actionCategory(
  e: LogEvent,
  moduleTypes: Map<number, string>,
): 'learn' | 'views' | 'att' | 'other' {
  if (e.kind === 'course_viewed') return 'views';
  if (e.kind === 'attendance_self') return 'att';
  const type = (e.cmid !== null ? moduleTypes.get(e.cmid) : undefined) ?? e.moduleType;
  if (type === 'attendance') return 'att';
  return type && LEARNING_MODULES.has(type) ? 'learn' : 'other';
}

export function dailyRows(ctx: StudentContext): DatasetRow[] {
  const moduleTypes = new Map(ctx.backup.modules.map((m) => [m.cmid, m.type]));
  const days = new Map<string, DayCount>();
  const otherModules = new Map<string, number>();
  for (const e of ctx.events) {
    const mssv = mssvOf(ctx, e.actorId);
    if (!mssv) continue;
    const k = `${mssv}|${vnDate(e.t)}`;
    const d = days.get(k) ?? { learn: 0, views: 0, att: 0, total: 0 };
    const cat = actionCategory(e, moduleTypes);
    d.total += 1;
    if (cat === 'learn') {
      d.learn += 1;
      d.firstLearn ??= e.t;
      d.lastLearn = e.t;
    } else if (cat === 'views') d.views += 1;
    else if (cat === 'att') d.att += 1;
    const type = e.cmid !== null ? (moduleTypes.get(e.cmid) ?? e.moduleType) : null;
    if (cat === 'other' && type) otherModules.set(type, (otherModules.get(type) ?? 0) + 1);
    days.set(k, d);
  }
  if (otherModules.size) {
    ctx.checks.add(
      'INFO',
      'NON_LEARNING_MODULES',
      'Sự kiện trên hoạt động KHÔNG tính là thao tác học (chỉ vào tổng sự kiện) — kiểm lại nếu khóa dùng hoạt động này để học',
      [...otherModules].map(([t, c]) => `${t}: ${c}`),
    );
  }
  return [...days].map(([k, d]) => {
    const [mssv = '', day = ''] = k.split('|');
    return {
      ma_lop_hoc_phan: ctx.section,
      mssv,
      ngay: day,
      thao_tac_hoc: String(d.learn),
      xem_trang_khoa: String(d.views),
      thao_tac_diem_danh: String(d.att),
      tong_su_kien: String(d.total),
      hoc_dau_luc: d.firstLearn ? vnIso(d.firstLearn) : '',
      hoc_cuoi_luc: d.lastLearn ? vnIso(d.lastLearn) : '',
    };
  });
}
