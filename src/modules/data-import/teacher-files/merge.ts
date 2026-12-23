/**
 * Lệnh ghép 4 file của giảng viên (Phase 15, docs/rules/12): sao lưu `.mbz` + điểm danh + sổ điểm
 * + nhật ký của 1 khóa → bộ dữ liệu chuẩn (14 bảng) + báo cáo kiểm tra chéo. Hàm thuần — đọc file
 * ở `read-files.ts`, ghi file ở `scripts/merge-teacher-files.ts`.
 */
import type { AttendanceExport } from './attendance';
import type { CourseBackup } from './backup';
import { CheckList } from './checks';
import { type DatasetRow, type DatasetTables, emptyTables, formatNumber } from './dataset-files';
import type { GradebookExport } from './gradebook';
import type { LogEvent, ParsedLogs } from './logs';
import { type Roster, resolveRoster, teacherIds } from './roster';
import * as S from './student-rows';
import {
  buildActivities,
  buildGroups,
  buildResources,
  buildSessions,
  formatAudience,
  moduleTimeline,
  plausibleAdded,
  type SessionInfo,
  type StructureContext,
} from './structure';
import { vnIso } from './time';

/** Phiên bản bộ ghép — ghi vào `lop-hoc-phan.csv` để biết bộ dữ liệu sinh bằng bản nào. */
export const MERGE_VERSION = '1.0.0';

export interface MergeInput {
  backup: CourseBackup;
  logs: ParsedLogs;
  attendance: AttendanceExport;
  gradebook: GradebookExport;
}

export interface MergeOptions {
  /** Mã lớp học phần; trống → Course ID number của khóa. */
  sectionCode?: string;
  /** Mã học kỳ ghi vào `lop-hoc-phan.csv` (trống = học kỳ chọn lúc nạp). */
  termCode?: string;
  /** Nhãn cột MSSV trong file điểm danh (khi nhãn lạ). */
  idColumn?: string;
  /** Đoán nhóm theo tên mục khi giảng viên không đặt giới hạn truy cập (mặc định bật). */
  guessGroups?: boolean;
}

export interface MergeSummary {
  courseName: string;
  sectionCode: string;
  moodleRelease: string;
  backupAt: number;
  logFrom: number | null;
  logUntil: number | null;
  gradebookAt: number | null;
  attendanceStudents: number;
  gradebookStudents: number;
  sessions: number;
  attendanceColumns: number;
  activities: number;
  resources: number;
  groups: number;
  logEvents: number;
  idSource: Roster['idSource'];
  internalIdSource: Roster['internalIdSource'];
}

export interface MergeResult {
  tables: DatasetTables;
  summary: MergeSummary;
  checks: CheckList;
}

function resolveSectionCode(backup: CourseBackup, option?: string): string {
  const code = (option ?? backup.course.idNumber).trim().toUpperCase();
  if (!/^[A-Z0-9._-]{4,30}$/.test(code)) {
    throw new Error(
      code
        ? `Mã lớp học phần "${code}" không hợp lệ (4–30 chữ cái / chữ số) — truyền --ma-lop-hoc-phan.`
        : 'Khóa học không có Course ID number — truyền --ma-lop-hoc-phan <mã lớp học phần>.',
    );
  }
  return code;
}

/** Người có nhật ký mà không có trong file điểm danh (bị hủy ghi danh?) — trừ giảng viên. */
function logOnlyPeople(input: MergeInput, roster: Roster, checks: CheckList): void {
  const teachers = teacherIds(input.logs.events);
  const unenrolled = new Set(
    input.logs.events.filter((e) => e.kind === 'unenrolled').map((e) => e.affectedId),
  );
  const people = new Map<number, { name: string; count: number }>();
  for (const e of input.logs.events) {
    if (e.actorId === null || roster.byInternalId.has(e.actorId) || teachers.has(e.actorId))
      continue;
    if (
      ![
        'course_viewed',
        'module_viewed',
        'attendance_self',
        'assign_submitted',
        'quiz_started',
      ].includes(e.kind)
    )
      continue;
    const p = people.get(e.actorId) ?? { name: e.actorName, count: 0 };
    p.count += 1;
    people.set(e.actorId, p);
  }
  if (!people.size) return;
  checks.add(
    'WARN',
    'LOG_WITHOUT_ATTENDANCE',
    'Có nhật ký mà không có trong file điểm danh (thường là em đã bị hủy ghi danh) — thao tác của các em này bị bỏ',
    [...people].map(
      ([id, p]) =>
        `id Moodle ${id} – ${p.name}: ${p.count} thao tác${unenrolled.has(id) ? ' (có sự kiện hủy ghi danh)' : ''}`,
    ),
  );
}

function studentSetChecks(roster: Roster, checks: CheckList): void {
  const att = new Set(roster.students.map((s) => s.mssv));
  const gb = new Set(roster.gradebookMssv.filter((m): m is string => !!m));
  const onlyAtt = [...att].filter((m) => !gb.has(m));
  const onlyGb = [...gb].filter((m) => !att.has(m));
  if (onlyAtt.length)
    checks.add(
      'WARN',
      'STUDENT_SET_MISMATCH',
      'Có trong file điểm danh, KHÔNG có trong sổ điểm',
      onlyAtt,
    );
  if (onlyGb.length)
    checks.add(
      'WARN',
      'STUDENT_SET_MISMATCH',
      'Có trong sổ điểm, KHÔNG có trong file điểm danh (không có điểm danh / truy cập)',
      onlyGb,
    );
  if (roster.gradebookMssv.some((m) => !m)) {
    checks.add(
      'WARN',
      'GRADEBOOK_ROW_NO_ID',
      'Dòng sổ điểm không xác định được MSSV — bỏ điểm của dòng đó',
      [`${roster.gradebookMssv.filter((m) => !m).length} dòng`],
    );
  }
}

function structureRows(
  ctx: StructureContext,
  section: string,
  tables: DatasetTables,
  sc: S.StudentContext,
): void {
  const { backup } = ctx;
  tables['buoi-hoc'] = sc.sessions.map((s, i) => {
    const raw = backup.sessions[i];
    const minutes = Math.round((s.end - s.start) / 60);
    if (minutes < 1 || minutes > 600)
      ctx.checks.add(
        'WARN',
        'DURATION_OUT_OF_RANGE',
        'Thời lượng buổi ngoài 1–600 phút — đã ghi về giới hạn gần nhất',
        [`${vnIso(s.start)}: ${minutes} phút`],
      );
    return {
      ma_lop_hoc_phan: section,
      ma_buoi: s.key,
      bat_dau: vnIso(s.start),
      thoi_luong_phut: String(Math.min(600, Math.max(1, minutes))),
      ma_nhom: ctx.groups.find((g) => g.id === s.groupId)?.key ?? '',
      tao_luc: '',
      mo_ta: (raw?.description ?? '').slice(0, 255),
      ma_nguon: String(s.id),
    };
  });
  tables.bai = sc.activities.map((a) => {
    const added = plausibleAdded(a.module, ctx);
    return {
      ma_lop_hoc_phan: section,
      ma_bai: a.key,
      loai: a.type,
      ten_bai: a.module.name,
      han_nop: a.module.due ? vnIso(a.module.due) : '',
      mo_tu: a.module.opens ? vnIso(a.module.opens) : '',
      them_luc: added ? vnIso(added) : '',
      diem_toi_da: a.maxScore !== null ? formatNumber(a.maxScore) : '',
      ap_dung: formatAudience(a.groupIds, ctx.groups),
      ma_nguon: String(a.cmid),
    };
  });
  tables['tai-lieu'] = sc.resources.flatMap((r) => {
    const posted =
      plausibleAdded(r.module, ctx) ?? ctx.timeline.firstUse.get(r.cmid) ?? backup.course.startDate;
    if (!posted) return [];
    const at = Math.max(posted, r.audience.dateFrom ?? 0);
    return [
      {
        ma_lop_hoc_phan: section,
        ma_tai_lieu: r.key,
        loai: r.type,
        ten: r.module.name,
        dang_luc: vnIso(at),
        ap_dung: formatAudience(r.audience.groupIds, ctx.groups),
        ma_nguon: String(r.cmid),
      },
    ];
  });
  const acronyms = new Map(
    backup.statuses.filter((s) => !s.deleted).map((s) => [s.acronym, s.description]),
  );
  const used = new Set(
    sc.roster.students.flatMap((s) =>
      s.attendance.cells.map((c) => c.acronym).filter((a): a is string => !!a),
    ),
  );
  const strange = [...used].filter((a) => !acronyms.has(a));
  if (strange.length)
    ctx.checks.add(
      'WARN',
      'UNKNOWN_STATUS',
      'Ký hiệu điểm danh lạ (không có trong cài đặt điểm danh của sao lưu) — Admin phải ghép khi nạp',
      strange,
    );
  for (const a of strange)
    acronyms.set(a, backup.statuses.find((s) => s.acronym === a)?.description ?? '');
  tables['ky-hieu-diem-danh'] = [...acronyms].map(([ky, mo]) => ({
    ma_lop_hoc_phan: section,
    ky_hieu: ky,
    mo_ta: mo,
    trang_thai: '',
  }));
}

/** Phần lõi dùng chung 2 đường (4 file giảng viên / web service Moodle — `../moodle/dataset.ts`). */
export interface DatasetSource {
  section: string;
  backup: CourseBackup;
  events: LogEvent[];
  roster: Roster;
  checks: CheckList;
  guessGroups: boolean;
}

export function datasetContext(src: DatasetSource): {
  ctx: StructureContext;
  sc: S.StudentContext;
} {
  const { section, backup, events, roster, checks } = src;
  const groups = buildGroups(backup, checks);
  const ctx: StructureContext = {
    backup,
    groups,
    checks,
    timeline: moduleTimeline(events),
    guessGroups: src.guessGroups,
  };
  const sc: S.StudentContext = {
    section,
    backup,
    roster,
    events,
    groups,
    sessions: buildSessions(backup, groups, checks),
    activities: buildActivities(ctx),
    resources: buildResources(ctx),
    checks,
  };
  return { ctx, sc };
}

/** 13 bảng (trừ `lop-hoc-phan`) từ ngữ cảnh đã dựng. */
export function buildTables(
  ctx: StructureContext,
  sc: S.StudentContext,
  parts: {
    members: Map<string, Set<number>>;
    columns: readonly (SessionInfo | null)[];
    grades: DatasetRow[];
    /** Lúc ghi danh khi nhật ký không còn sự kiện ghi danh (web service). */
    enrolledFallback?: Map<string, number>;
  },
): DatasetTables {
  const tables = emptyTables();
  structureRows(ctx, sc.section, tables, sc);
  tables.nhom = S.groupRows(sc, parts.members);
  tables['ghi-danh'] = S.enrolmentRows(sc, parts.enrolledFallback).rows;
  tables['diem-danh-buoi'] = S.attendanceRows(sc, parts.columns, S.selfMarks(sc, parts.members));
  tables['han-rieng'] = S.dueOverrideRows(sc);
  tables['luot-trac-nghiem'] = S.quizAttemptRows(sc);
  tables['nop-bai'] = S.submissionRows(sc);
  tables['diem-bai'] = parts.grades;
  tables['mo-tai-lieu'] = S.resourceViewRows(sc);
  tables['truy-cap-ngay'] = S.dailyRows(sc);
  return tables;
}

/** Ghép 4 file → bộ dữ liệu chuẩn + kiểm tra chéo. */
export function mergeTeacherFiles(input: MergeInput, options: MergeOptions = {}): MergeResult {
  const checks = new CheckList();
  const { backup, logs, attendance, gradebook } = input;
  const section = resolveSectionCode(backup, options.sectionCode);
  if (backup.attendanceCmids.length !== 1) {
    checks.add(
      backup.attendanceCmids.length ? 'WARN' : 'ERROR',
      'ATTENDANCE_ACTIVITY_COUNT',
      'Khóa cần đúng 1 hoạt động Điểm danh',
      [`Sao lưu có ${backup.attendanceCmids.length}`],
    );
  }
  if (logs.badTimeRows)
    checks.add('WARN', 'BAD_LOG_TIME', 'Dòng nhật ký không đọc được thời gian (bỏ qua)', [
      `${logs.badTimeRows} dòng`,
    ]);
  const roster = resolveRoster(attendance, gradebook, logs.events, checks, options.idColumn);
  const { ctx, sc } = datasetContext({
    section,
    backup,
    events: logs.events,
    roster,
    checks,
    guessGroups: options.guessGroups ?? true,
  });
  const tables = buildTables(ctx, sc, {
    members: S.membership(sc, attendance),
    columns: S.mapSessionColumns(attendance, sc.sessions, checks),
    grades: S.gradeRows(sc, gradebook),
  });
  S.extensionChecks(sc);
  logOnlyPeople(input, roster, checks);
  studentSetChecks(roster, checks);
  const first = logs.events[0]?.t ?? null;
  const last = logs.events[logs.events.length - 1]?.t ?? null;
  tables['lop-hoc-phan'] = [
    {
      ma_lop_hoc_phan: section,
      ma_hoc_phan: '',
      ten_hoc_phan: backup.course.fullName.slice(0, 255),
      hoc_ky: options.termCode ?? '',
      nguon: 'TEACHER_FILES',
      phien_ban_bo_ghep: MERGE_VERSION,
      nhat_ky_tu: first ? vnIso(first) : '',
      nhat_ky_toi: last ? vnIso(last) : '',
      sao_luu_luc: backup.course.backupAt ? vnIso(backup.course.backupAt) : '',
      xuat_diem_danh_luc: '',
      xuat_so_diem_luc: gradebook.downloadedAt ? vnIso(gradebook.downloadedAt) : '',
      so_bai_ca_ky: String(sc.activities.length),
    },
  ];
  return {
    tables,
    checks,
    summary: {
      courseName: backup.course.fullName,
      sectionCode: section,
      moodleRelease: backup.course.release,
      backupAt: backup.course.backupAt,
      logFrom: first,
      logUntil: last,
      gradebookAt: gradebook.downloadedAt,
      attendanceStudents: roster.students.length,
      gradebookStudents: gradebook.rows.length,
      sessions: sc.sessions.length,
      attendanceColumns: attendance.sessionHeaders.length,
      activities: sc.activities.length,
      resources: sc.resources.length,
      groups: sc.groups.length,
      logEvents: logs.events.length,
      idSource: roster.idSource,
      internalIdSource: roster.internalIdSource,
    },
  };
}
