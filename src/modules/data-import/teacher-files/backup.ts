/**
 * Cấu trúc khóa học từ sao lưu `.mbz` của giảng viên (không kèm sinh viên): buổi điểm danh, ký
 * hiệu, bài (nộp bài + trắc nghiệm), tài liệu, nhóm, mục, giới hạn truy cập, cột điểm. Hàm thuần
 * trên các file XML đã đọc (`archive.ts`).
 */
import { child, childrenOf, descendants, intOf, parseXml, textOf, type XmlNode } from './xml';

export interface BackupCourse {
  fullName: string;
  shortName: string;
  idNumber: string;
  startDate: number;
  endDate: number;
  backupAt: number;
  release: string;
}

export interface BackupSection {
  id: number;
  number: number;
  name: string;
  visible: boolean;
  availability: string;
}

export interface BackupModule {
  cmid: number;
  /** Tên module Moodle: `assign`, `quiz`, `resource`, `url`, `attendance`… */
  type: string;
  /** id bản ghi của hoạt động (khác cmid) — để ghép với cột điểm. */
  instanceId: number;
  name: string;
  idNumber: string;
  added: number;
  visible: boolean;
  sectionId: number;
  availability: string;
  /** assign: hạn nộp; quiz: hạn nộp (Moodle ≥ 5.1) hoặc giờ đóng. 0 = không có. */
  due: number;
  /** assign: cho nộp từ; quiz: giờ mở. 0 = không có. */
  opens: number;
  /** Điểm tối đa trong cài đặt hoạt động (0 = không chấm điểm). */
  maxGrade: number;
  /** Hạn riêng theo nhóm (sao lưu không kèm sinh viên chỉ có hạn riêng theo nhóm). */
  groupOverrides: { groupId: number; due: number; setAt?: number }[];
  /** Hạn riêng / gia hạn cá nhân — chỉ web service có (sao lưu không kèm sinh viên thì không). */
  userOverrides?: { userId: number; due: number; setAt?: number }[];
}

export interface BackupSession {
  id: number;
  groupId: number;
  start: number;
  durationSeconds: number;
  description: string;
  /** Sinh viên được tự điểm danh sớm bao nhiêu giây trước giờ bắt đầu. */
  earlySeconds: number;
}

export interface BackupStatus {
  acronym: string;
  description: string;
  deleted: boolean;
}

export interface BackupGradeItem {
  id: number;
  itemType: string;
  itemModule: string;
  itemInstance: number;
  name: string;
  maxGrade: number;
  sortOrder: number;
}

export interface BackupGroup {
  id: number;
  name: string;
  idNumber: string;
}

export interface CourseBackup {
  course: BackupCourse;
  sections: BackupSection[];
  modules: BackupModule[];
  attendanceCmids: number[];
  sessions: BackupSession[];
  statuses: BackupStatus[];
  gradeItems: BackupGradeItem[];
  groups: BackupGroup[];
  groupings: { id: number; name: string; groupIds: number[] }[];
}

const xmlOf = (entries: Map<string, string>, path: string): XmlNode | undefined => {
  const text = entries.get(path);
  return text === undefined ? undefined : parseXml(text);
};

/** Bỏ thẻ HTML của mô tả. */
const plain = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function readCourse(entries: Map<string, string>): BackupCourse {
  const info = child(xmlOf(entries, 'moodle_backup.xml'), 'information');
  if (!info)
    throw new Error('Sao lưu thiếu moodle_backup.xml — không phải sao lưu khóa học Moodle.');
  const course = xmlOf(entries, 'course/course.xml');
  return {
    fullName: textOf(course, 'fullname') || textOf(info, 'original_course_fullname'),
    shortName: textOf(course, 'shortname') || textOf(info, 'original_course_shortname'),
    idNumber: textOf(course, 'idnumber'),
    startDate: intOf(info, 'original_course_startdate'),
    endDate: intOf(info, 'original_course_enddate'),
    backupAt: intOf(info, 'backup_date'),
    release: textOf(info, 'moodle_release'),
  };
}

function readSections(entries: Map<string, string>): BackupSection[] {
  const out: BackupSection[] = [];
  for (const [path, text] of entries) {
    if (!/^sections\/section_\d+\/section\.xml$/.test(path)) continue;
    const s = parseXml(text);
    out.push({
      id: Number(s.attrs.id),
      number: intOf(s, 'number'),
      name: textOf(s, 'name'),
      visible: textOf(s, 'visible') !== '0',
      availability: textOf(s, 'availabilityjson'),
    });
  }
  return out.sort((a, b) => a.number - b.number);
}

function overridesOf(act: XmlNode | undefined, dueTag: string) {
  return descendants(act, 'override')
    .filter((o) => intOf(o, 'groupid') > 0 && intOf(o, dueTag) > 0)
    .map((o) => ({ groupId: intOf(o, 'groupid'), due: intOf(o, dueTag) }));
}

function readModule(entries: Map<string, string>, type: string, cmid: number): BackupModule {
  const dir = `activities/${type}_${cmid}`;
  const meta = xmlOf(entries, `${dir}/module.xml`);
  const wrapper = xmlOf(entries, `${dir}/${type}.xml`);
  const act = wrapper?.children[0];
  const base = {
    cmid,
    type,
    instanceId: Number(wrapper?.attrs.id ?? 0),
    name: textOf(act, 'name'),
    idNumber: textOf(meta, 'idnumber'),
    added: intOf(meta, 'added'),
    visible: textOf(meta, 'visible') !== '0',
    sectionId: intOf(meta, 'sectionid'),
    availability: textOf(meta, 'availability'),
    due: 0,
    opens: 0,
    maxGrade: Number(textOf(act, 'grade')) || 0,
    groupOverrides: [] as BackupModule['groupOverrides'],
  };
  if (type === 'assign') {
    base.due = intOf(act, 'duedate');
    base.opens = intOf(act, 'allowsubmissionsfromdate');
    base.groupOverrides = overridesOf(act, 'duedate');
  } else if (type === 'quiz') {
    // Moodle ≥ 5.1 tách "hạn nộp" khỏi "giờ đóng"; bản cũ chỉ có giờ đóng.
    base.due = intOf(act, 'duedate') || intOf(act, 'timeclose');
    base.opens = intOf(act, 'timeopen');
    base.groupOverrides = overridesOf(act, 'timeclose');
  }
  return base;
}

function readAttendance(entries: Map<string, string>, cmid: number) {
  const act = xmlOf(entries, `activities/attendance_${cmid}/attendance.xml`)?.children[0];
  const sessions = descendants(act, 'session').map((s) => ({
    id: Number(s.attrs.id),
    groupId: intOf(s, 'groupid'),
    start: intOf(s, 'sessdate'),
    durationSeconds: intOf(s, 'duration'),
    description: plain(textOf(s, 'description')),
    earlySeconds: intOf(s, 'studentsearlyopentime'),
  }));
  const statuses = descendants(act, 'status').map((s) => ({
    acronym: textOf(s, 'acronym'),
    description: textOf(s, 'description'),
    deleted: textOf(s, 'deleted') === '1',
  }));
  return { sessions, statuses };
}

/** Cột điểm: `gradebook.xml` (tổng khóa, nhóm điểm, cột nhập tay) + `activities/<mod>_<cmid>/grades.xml` (cột của hoạt động). */
function readGradeItems(entries: Map<string, string>): BackupGradeItem[] {
  const files = [...entries.keys()].filter(
    (p) => p === 'gradebook.xml' || /^activities\/[a-z0-9]+_\d+\/grades\.xml$/.test(p),
  );
  return files
    .flatMap((p) => descendants(xmlOf(entries, p), 'grade_item'))
    .map((g) => ({
      id: Number(g.attrs.id),
      itemType: textOf(g, 'itemtype'),
      itemModule: textOf(g, 'itemmodule'),
      itemInstance: intOf(g, 'iteminstance'),
      name: textOf(g, 'itemname'),
      maxGrade: Number(textOf(g, 'grademax')) || 0,
      sortOrder: intOf(g, 'sortorder'),
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function readGroups(entries: Map<string, string>) {
  const root = xmlOf(entries, 'groups.xml');
  const groups = childrenOf(root, 'group').map((g) => ({
    id: Number(g.attrs.id),
    name: textOf(g, 'name'),
    idNumber: textOf(g, 'idnumber'),
  }));
  const groupings = descendants(root, 'grouping').map((g) => ({
    id: Number(g.attrs.id),
    name: textOf(g, 'name'),
    groupIds: descendants(g, 'grouping_group').map((gg) => intOf(gg, 'groupid')),
  }));
  return { groups, groupings };
}

/** Dựng cấu trúc khóa từ các file XML của sao lưu. */
export function parseCourseBackup(entries: Map<string, string>): CourseBackup {
  const modules: BackupModule[] = [];
  for (const path of entries.keys()) {
    const m = /^activities\/([a-z0-9]+)_(\d+)\/module\.xml$/.exec(path);
    if (m) modules.push(readModule(entries, m[1] ?? '', Number(m[2])));
  }
  modules.sort((a, b) => a.cmid - b.cmid);
  const attendanceCmids = modules.filter((m) => m.type === 'attendance').map((m) => m.cmid);
  const sessions: BackupSession[] = [];
  const statuses: BackupStatus[] = [];
  for (const cmid of attendanceCmids) {
    const a = readAttendance(entries, cmid);
    sessions.push(...a.sessions);
    statuses.push(...a.statuses);
  }
  sessions.sort((a, b) => a.start - b.start || a.id - b.id);
  return {
    course: readCourse(entries),
    sections: readSections(entries),
    modules,
    attendanceCmids,
    sessions,
    statuses,
    gradeItems: readGradeItems(entries),
    ...readGroups(entries),
  };
}
