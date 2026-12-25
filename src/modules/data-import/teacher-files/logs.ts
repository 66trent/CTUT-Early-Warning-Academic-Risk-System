/**
 * Nhật ký khóa học (Khóa học → Báo cáo → Nhật ký → Tải xuống, `.xlsx` / `.csv`). Nhận nhãn cột
 * tiếng Anh và tiếng Việt; loại sự kiện đọc từ cột Mô tả — Moodle ghi mô tả bằng tiếng Anh ở mọi
 * gói ngôn ngữ (tên sự kiện thì được dịch), nên cách đọc này không phụ thuộc gói tiếng Việt.
 */
import { labelKey } from '../parsing/values';
import { cellText, type SheetRows } from './sheet';
import { parseLogTime } from './time';
import { decodeEntities } from './xml';

export type LogKind =
  | 'course_viewed'
  | 'module_viewed'
  | 'attendance_self'
  | 'assign_submitted'
  | 'quiz_started'
  | 'quiz_submitted'
  | 'enrolled'
  | 'unenrolled'
  | 'group_added'
  | 'group_removed'
  | 'extension'
  | 'user_graded'
  | 'module_created'
  | 'other';

export interface LogEvent {
  /** Giây Unix. */
  t: number;
  kind: LogKind;
  /** id nội bộ Moodle của người thực hiện (đầu mô tả); null = hệ thống. */
  actorId: number | null;
  /** id nội bộ của người bị tác động (ghi danh, nhóm, gia hạn, chấm điểm). */
  affectedId: number | null;
  /** Họ tên người thực hiện — CHỈ dùng ghép mã khi file điểm danh thiếu ô mã, không ghi ra. */
  actorName: string;
  cmid: number | null;
  /** Loại module trong mô tả (`'resource' activity`). */
  moduleType: string | null;
  groupId: number | null;
  attemptId: number | null;
  gradeItemId: number | null;
  enrolMethod: string | null;
}

/** Nhãn cột nhật ký: tiếng Anh + gói tiếng Việt của Moodle 4.1 ("Thời gian", "Tên đầy đủ", "Mô tả"). */
const LOG_COLUMNS = {
  time: ['time', 'thoi_gian'],
  actorName: [
    'user_full_name',
    'ten_day_du',
    'ho_ten_nguoi_dung',
    'ten_day_du_nguoi_dung',
    'ho_va_ten',
  ],
  description: ['description', 'mo_ta'],
} as const;

type LogColumn = keyof typeof LOG_COLUMNS;

/** Vị trí cột theo nhãn; thiếu cột bắt buộc → null. */
export function findLogColumns(header: readonly string[]): Record<LogColumn, number> | null {
  const keys = header.map((h) => labelKey(h));
  const out = {} as Record<LogColumn, number>;
  for (const [name, aliases] of Object.entries(LOG_COLUMNS) as [LogColumn, readonly string[]][]) {
    const index = keys.findIndex((k) => aliases.includes(k));
    if (index === -1) return null;
    out[name] = index;
  }
  return out;
}

const num = (m: RegExpExecArray | null, i: number) => (m?.[i] ? Number(m[i]) : null);

interface Pattern {
  kind: LogKind;
  re: RegExp;
  /** Vị trí nhóm bắt: người bị tác động, cmid, nhóm, lượt làm, cột điểm, kiểu ghi danh. */
  groups: Partial<
    Record<'affected' | 'cmid' | 'group' | 'attempt' | 'gradeItem' | 'method' | 'module', number>
  >;
}

const U = "The user with id '(\\d+)'";
const PATTERNS: Pattern[] = [
  { kind: 'course_viewed', re: new RegExp(`^${U} viewed the course with id`), groups: {} },
  {
    kind: 'module_viewed',
    re: new RegExp(`^${U} viewed the '(\\w+)' activity with course module id '(\\d+)'`),
    groups: { module: 2, cmid: 3 },
  },
  { kind: 'attendance_self', re: /^Student with id (\d+) took attendance/, groups: {} },
  {
    kind: 'assign_submitted',
    re: new RegExp(
      `^${U} has submitted the submission with id '\\d+' for the assignment with course module id '(\\d+)'`,
    ),
    groups: { cmid: 2 },
  },
  {
    kind: 'quiz_started',
    re: new RegExp(
      `^${U} has started the attempt with id '(\\d+)' for the quiz with course module id '(\\d+)'`,
    ),
    groups: { attempt: 2, cmid: 3 },
  },
  {
    kind: 'quiz_submitted',
    re: new RegExp(
      `^${U} has submitted the attempt with id '(\\d+)' for the quiz with course module id '(\\d+)'`,
    ),
    groups: { attempt: 2, cmid: 3 },
  },
  {
    kind: 'enrolled',
    re: new RegExp(
      `^${U} enrolled the user with id '(\\d+)' using the enrolment method '([\\w-]+)'`,
    ),
    groups: { affected: 2, method: 3 },
  },
  {
    kind: 'unenrolled',
    re: new RegExp(`^${U} unenrolled the user with id '(\\d+)'`),
    groups: { affected: 2 },
  },
  {
    kind: 'group_added',
    re: new RegExp(`^${U} added the user with id '(\\d+)' to the group with id '(\\d+)'`),
    groups: { affected: 2, group: 3 },
  },
  {
    kind: 'group_removed',
    re: new RegExp(`^${U} removed the user with id '(\\d+)' from the group with id '(\\d+)'`),
    groups: { affected: 2, group: 3 },
  },
  {
    kind: 'extension',
    re: new RegExp(
      `^${U} has granted an extension for the user with id '(\\d+)' for the assignment with course module id '(\\d+)'`,
    ),
    groups: { affected: 2, cmid: 3 },
  },
  {
    kind: 'user_graded',
    re: new RegExp(
      `^${U} updated the grade with id '\\d+' for the user with id '(\\d+)' for the grade item with id '(\\d+)'`,
    ),
    groups: { affected: 2, gradeItem: 3 },
  },
  {
    kind: 'module_created',
    re: new RegExp(`^${U} created the '(\\w+)' activity with course module id '(\\d+)'`),
    groups: { module: 2, cmid: 3 },
  },
];

const ACTOR = /^(?:The user|Student|User) with id '?(\d+)'?/;
const CMID = /course module id '(\d+)'/;
const MODULE = /the '(\w+)' activity/;

/** 1 dòng mô tả → loại sự kiện + các mã trong mô tả. */
export function classifyDescription(description: string): Omit<LogEvent, 't' | 'actorName'> {
  for (const p of PATTERNS) {
    const m = p.re.exec(description);
    if (!m) continue;
    const g = p.groups;
    return {
      kind: p.kind,
      actorId: num(m, 1),
      affectedId: g.affected ? num(m, g.affected) : null,
      cmid: g.cmid ? num(m, g.cmid) : null,
      moduleType: g.module ? (m[g.module] ?? null) : null,
      groupId: g.group ? num(m, g.group) : null,
      attemptId: g.attempt ? num(m, g.attempt) : null,
      gradeItemId: g.gradeItem ? num(m, g.gradeItem) : null,
      enrolMethod: g.method ? (m[g.method] ?? null) : null,
    };
  }
  return {
    kind: 'other',
    actorId: num(ACTOR.exec(description), 1),
    affectedId: null,
    cmid: num(CMID.exec(description), 1),
    moduleType: MODULE.exec(description)?.[1] ?? null,
    groupId: null,
    attemptId: null,
    gradeItemId: null,
    enrolMethod: null,
  };
}

export interface ParsedLogs {
  events: LogEvent[];
  /** Dòng không đọc được thời gian (bỏ qua, báo cáo). */
  badTimeRows: number;
}

/** Moodle 4.1 ghi ô nhật ký ở dạng HTML (`&#039;2&#039;`), bản mới ghi chữ thường → giải mã trước khi đọc. */
const plainText = (cell: SheetRows[number][number] | undefined) => decodeEntities(cellText(cell));

/** Sheet nhật ký → sự kiện xếp theo giờ (file tải về thường mới nhất trước). */
export function parseLogs(rows: SheetRows): ParsedLogs {
  const header = (rows[0] ?? []).map((c) => cellText(c));
  const cols = findLogColumns(header);
  if (!cols) {
    throw new Error(
      'File nhật ký thiếu cột Thời gian / Họ tên người dùng / Mô tả (Time / User full name / Description).',
    );
  }
  const events: LogEvent[] = [];
  let badTimeRows = 0;
  for (const row of rows.slice(1)) {
    const description = plainText(row[cols.description]);
    if (!description && !cellText(row[cols.time])) continue;
    const t = parseLogTime(row[cols.time]);
    if (t === null) {
      badTimeRows += 1;
      continue;
    }
    events.push({
      t,
      actorName: plainText(row[cols.actorName]),
      ...classifyDescription(description),
    });
  }
  // File mới nhất trước → đảo lại để các sự kiện cùng giây giữ đúng thứ tự xảy ra.
  if (events.length > 1 && (events[0]?.t ?? 0) > (events[events.length - 1]?.t ?? 0)) {
    events.reverse();
  }
  events.sort((a, b) => a.t - b.t);
  return { events, badTimeRows };
}
