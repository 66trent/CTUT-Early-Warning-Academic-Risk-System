/**
 * Ảnh chụp khóa + nhật ký từ web service Moodle → bộ dữ liệu chuẩn (Phase 18, docs/rules/12). Dựng
 * lại đúng các kiểu mà lệnh ghép 4 file đọc từ sao lưu / nhật ký rồi dùng CHUNG lõi `teacher-files`
 * → 2 đường cho cùng 1 bộ dữ liệu. Khác biệt có chủ đích: web service biết hạn riêng cá nhân và lúc
 * đặt hạn riêng (4 file không có). Hàm thuần.
 */
import type { BackupModule, CourseBackup } from '../teacher-files/backup';
import { CheckList } from '../teacher-files/checks';
import type { DatasetTables } from '../teacher-files/dataset-files';
import type { LogEvent, LogKind } from '../teacher-files/logs';
import { buildTables, datasetContext } from '../teacher-files/merge';
import type { Roster } from '../teacher-files/roster';
import { type GradeCell, gradeCellRows } from '../teacher-files/student-rows';
import { vnDate, vnIso } from '../teacher-files/time';
import type { CourseSnapshot, RawLogEvent, SnapshotModule } from './schemas';

/** Phiên bản cách quy đổi web service → bộ dữ liệu chuẩn (ghi ở `phien_ban_bo_ghep`). */
export const MOODLE_DATASET_VERSION = 'ws-1.0.0';

/** Người dùng Moodle → MSSV trong EWARS (null = chưa có hồ sơ). */
export type StudentResolver = (user: { idnumber: string; email: string }) => string | null;

interface EventRule {
  kind: LogKind;
  /** Người làm nằm ở `relateduserid` (trắc nghiệm). */
  actorIsRelated?: boolean;
  /** Moodle tự làm (chấm tự động), không phải thao tác của người dùng. */
  system?: boolean;
  affected?: boolean;
  object?: 'attemptId' | 'groupId' | 'cmid';
  /** Giá trị `extra` là gì. */
  extra?: 'gradeItemId' | 'enrolMethod' | 'moduleType';
  /** Mô tả của sự kiện trong nhật ký tải về không có mã hoạt động → bỏ để 2 đường giống nhau. */
  noCmid?: boolean;
}

const EVENT_RULES: Record<string, EventRule> = {
  'core\\event\\course_viewed': { kind: 'course_viewed', noCmid: true },
  'mod_attendance\\event\\attendance_taken_by_student': { kind: 'attendance_self', noCmid: true },
  'mod_assign\\event\\assessable_submitted': { kind: 'assign_submitted' },
  'mod_quiz\\event\\attempt_started': {
    kind: 'quiz_started',
    actorIsRelated: true,
    object: 'attemptId',
  },
  'mod_quiz\\event\\attempt_submitted': {
    kind: 'quiz_submitted',
    actorIsRelated: true,
    object: 'attemptId',
  },
  'mod_quiz\\event\\attempt_graded': { kind: 'other', system: true },
  'core\\event\\user_enrolment_created': { kind: 'enrolled', affected: true, extra: 'enrolMethod' },
  'core\\event\\user_enrolment_deleted': { kind: 'unenrolled', affected: true },
  'core\\event\\group_member_added': { kind: 'group_added', affected: true, object: 'groupId' },
  'core\\event\\group_member_removed': { kind: 'group_removed', affected: true, object: 'groupId' },
  'mod_assign\\event\\extension_granted': { kind: 'extension', affected: true },
  'core\\event\\user_graded': {
    kind: 'user_graded',
    affected: true,
    extra: 'gradeItemId',
    noCmid: true,
  },
  'core\\event\\course_module_created': {
    kind: 'module_created',
    object: 'cmid',
    extra: 'moduleType',
  },
};
const MODULE_VIEWED = /^mod_(\w+)\\event\\course_module_viewed$/;
const orNull = (n: number) => (n > 0 ? n : null);

/** Sự kiện web service → `LogEvent` của lệnh ghép (cùng loại, cùng người, cùng mã hoạt động). */
export function toLogEvent(e: RawLogEvent): LogEvent {
  const viewed = MODULE_VIEWED.exec(e.name);
  const rule: EventRule = viewed ? { kind: 'module_viewed' } : (EVENT_RULES[e.name] ?? OTHER);
  const isExtra = (x: EventRule['extra']) => rule.extra === x && e.extra !== '';
  return {
    t: e.t,
    kind: rule.kind,
    actorId: rule.system
      ? null
      : orNull(rule.actorIsRelated ? e.relateduserid || e.userid : e.userid),
    affectedId: rule.affected ? orNull(e.relateduserid) : null,
    actorName: '',
    cmid: rule.noCmid ? null : orNull(rule.object === 'cmid' ? e.objectid : e.cmid),
    moduleType: viewed ? (viewed[1] ?? null) : isExtra('moduleType') ? e.extra : null,
    groupId: rule.object === 'groupId' ? orNull(e.objectid) : null,
    attemptId: rule.object === 'attemptId' ? orNull(e.objectid) : null,
    gradeItemId: isExtra('gradeItemId') ? Number(e.extra) : null,
    enrolMethod: isExtra('enrolMethod') ? e.extra : null,
  };
}
const OTHER: EventRule = { kind: 'other' };

const PERSONAL_DUE =
  /^mod_(?:assign\\event\\extension_granted|(?:assign|quiz)\\event\\user_override_(?:created|updated))$/;
const GROUP_DUE = /^mod_(?:assign|quiz)\\event\\group_override_(?:created|updated)$/;

/** Lúc đặt hạn riêng gần nhất: khóa `u<người>|<cmid>` hoặc `g<nhóm>|<cmid>`. */
function overrideTimes(events: readonly RawLogEvent[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of events) {
    if (PERSONAL_DUE.test(e.name)) out.set(`u${e.relateduserid}|${e.cmid}`, e.t);
    if (GROUP_DUE.test(e.name)) out.set(`g${e.extra}|${e.cmid}`, e.t);
  }
  return out;
}

function toBackupModule(m: SnapshotModule, setAt: Map<string, number>): BackupModule {
  return {
    cmid: m.cmid,
    type: m.type,
    instanceId: m.instance,
    name: m.name,
    idNumber: m.idnumber,
    added: m.added,
    visible: m.visible,
    sectionId: m.section,
    availability: m.availability,
    due: m.due,
    opens: m.opens,
    maxGrade: m.maxgrade,
    groupOverrides: m.overrides
      .filter((o) => o.groupid > 0)
      .map((o) => ({
        groupId: o.groupid,
        due: o.due,
        setAt: setAt.get(`g${o.groupid}|${m.cmid}`),
      })),
    userOverrides: m.overrides
      .filter((o) => o.userid > 0)
      .map((o) => ({ userId: o.userid, due: o.due, setAt: setAt.get(`u${o.userid}|${m.cmid}`) })),
  };
}

export function toCourseBackup(
  snapshot: CourseSnapshot,
  events: readonly RawLogEvent[] = [],
): CourseBackup {
  const setAt = overrideTimes(events);
  const { course } = snapshot;
  return {
    course: {
      fullName: course.fullname,
      shortName: course.shortname,
      idNumber: course.idnumber,
      startDate: course.startdate,
      endDate: course.enddate,
      backupAt: 0,
      release: course.release,
    },
    sections: snapshot.sections,
    modules: snapshot.modules.map((m) => toBackupModule(m, setAt)),
    attendanceCmids: snapshot.modules.filter((m) => m.type === 'attendance').map((m) => m.cmid),
    sessions: snapshot.sessions.map((s) => ({
      id: s.id,
      groupId: s.groupid,
      start: s.start,
      durationSeconds: s.duration,
      description: s.description,
      earlySeconds: s.early,
    })),
    statuses: snapshot.statuses,
    gradeItems: snapshot.gradeitems.map((g) => ({
      id: g.id,
      itemType: g.itemtype,
      itemModule: g.itemmodule,
      itemInstance: g.iteminstance,
      name: g.name,
      maxGrade: g.grademax,
      sortOrder: g.sortorder,
    })),
    groups: snapshot.groups.map((g) => ({ id: g.id, name: g.name, idNumber: g.idnumber })),
    groupings: snapshot.groupings.map((g) => ({ id: g.id, name: g.name, groupIds: g.groupids })),
  };
}

export interface UnknownStudent {
  moodleUserId: number;
  idnumber: string | null;
  email: string | null;
}

/** Sinh viên có hồ sơ EWARS (kèm ô điểm danh theo thứ tự buổi) + sinh viên chưa có hồ sơ (bỏ qua). */
function rosterOf(snapshot: CourseSnapshot, resolve: StudentResolver) {
  const acronymOf = new Map(snapshot.statuses.map((s) => [s.id, s.acronym]));
  const marks = new Map(snapshot.marks.map((m) => [`${m.userid}|${m.sessionid}`, m.statusid]));
  const unknown: UnknownStudent[] = [];
  const enrolled = new Map<string, number>();
  const byInternalId = new Map<number, string>();
  const students: Roster['students'] = [];
  for (const u of snapshot.students) {
    const mssv = resolve({ idnumber: u.idnumber, email: u.email });
    if (!mssv) {
      unknown.push({
        moodleUserId: u.userid,
        idnumber: u.idnumber || null,
        email: u.email || null,
      });
      continue;
    }
    // 2 tài khoản Moodle cùng 1 hồ sơ → giữ tài khoản đầu (không trộn dữ liệu 2 người).
    if (enrolled.has(mssv)) continue;
    byInternalId.set(u.userid, mssv);
    enrolled.set(mssv, u.enrolled);
    const cells = snapshot.sessions.map((s) => ({
      acronym: acronymOf.get(marks.get(`${u.userid}|${s.id}`) ?? 0) ?? null,
      note: null,
      remark: null,
    }));
    students.push({ mssv, lastName: '', firstName: '', attendance: { identity: {}, cells } });
  }
  students.sort((a, b) => a.mssv.localeCompare(b.mssv));
  const roster: Roster = {
    students,
    byInternalId,
    gradebookMssv: [],
    idSource: 'ID_COLUMN',
    internalIdSource: 'ID_COLUMN',
  };
  return { roster, unknown, enrolled };
}

export interface MoodleDatasetInput {
  snapshot: CourseSnapshot;
  events: readonly RawLogEvent[];
  sectionCode: string;
  /** Mã + tên học phần Admin đặt ở trang Kết nối Moodle. */
  courseId: string;
  courseName: string;
  termCode: string;
  resolve: StudentResolver;
  /** Lúc đồng bộ — độ phủ nhật ký ghi theo ĐẦU NGÀY để đồng bộ lại trong ngày không tạo khác biệt giả. */
  syncedAt: Date;
}

export interface MoodleDataset {
  tables: DatasetTables;
  /** Mục cần xem của kiểm tra chéo (hiện ở trang Kết nối Moodle). */
  notes: string[];
  unknownStudents: UnknownStudent[];
  studentIds: string[];
}

export function buildMoodleDataset(input: MoodleDatasetInput): MoodleDataset {
  const { snapshot, sectionCode: section } = input;
  const checks = new CheckList();
  const { roster, unknown, enrolled } = rosterOf(snapshot, input.resolve);
  const events = [...input.events].sort((a, b) => a.t - b.t || a.id - b.id);
  const { ctx, sc } = datasetContext({
    section,
    backup: toCourseBackup(snapshot, events),
    events: events.map(toLogEvent),
    roster,
    checks,
    guessGroups: true,
  });
  const members = new Map<string, Set<number>>();
  for (const g of snapshot.groups) {
    for (const userId of g.members) {
      const mssv = roster.byInternalId.get(userId);
      if (mssv) members.set(mssv, (members.get(mssv) ?? new Set()).add(g.id));
    }
  }
  const byItem = new Map(sc.activities.map((a) => [a.gradeItemId, a]));
  const cells = snapshot.grades.flatMap((g): GradeCell[] => {
    const activity = byItem.get(g.itemid);
    const mssv = roster.byInternalId.get(g.userid);
    return activity && mssv ? [{ mssv, activity, score: g.grade }] : [];
  });
  const tables = buildTables(ctx, sc, {
    members,
    columns: sc.sessions,
    grades: gradeCellRows(sc, cells),
    enrolledFallback: new Map([...enrolled].filter(([, t]) => t > 0)),
  });
  const day = `${vnDate(Math.floor(input.syncedAt.getTime() / 1000))}T00:00:00+07:00`;
  const first = events[0]?.t;
  tables['lop-hoc-phan'] = [
    {
      ma_lop_hoc_phan: section,
      ma_hoc_phan: input.courseId,
      ten_hoc_phan: input.courseName,
      hoc_ky: input.termCode,
      nguon: 'MOODLE_WS',
      phien_ban_bo_ghep: MOODLE_DATASET_VERSION,
      nhat_ky_tu: first ? vnIso(first) : '',
      nhat_ky_toi: first && first * 1000 > Date.parse(day) ? vnIso(first) : first ? day : '',
      sao_luu_luc: day,
      xuat_diem_danh_luc: '',
      xuat_so_diem_luc: '',
      so_bai_ca_ky: String(sc.activities.length),
    },
  ];
  return {
    tables,
    notes: checks.items
      .filter((i) => i.level !== 'INFO')
      .map((i) => `${i.title}${i.details.length ? `: ${i.details.slice(0, 3).join('; ')}` : ''}`),
    unknownStudents: unknown,
    studentIds: roster.students.map((s) => s.mssv),
  };
}
