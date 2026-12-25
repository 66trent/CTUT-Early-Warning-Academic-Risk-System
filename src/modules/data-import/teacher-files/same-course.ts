/**
 * Chặn file của lớp khác lẫn vào 4 file của 1 khóa (docs/rules/12 "Lệnh ghép 4 file"). Đối chiếu 5
 * cặp file, vì mỗi dấu hiệu riêng lẻ đều có lúc đánh lừa: hai lớp cùng môn có thể trùng giờ học và
 * tên bài; cùng một lớp sinh hoạt học hai môn thì trùng gần hết sinh viên.
 */
import { labelKey } from '../parsing/values';
import { CheckList } from './checks';
import { normalizeName } from './keys';
import type { LogEvent } from './logs';
import type { MergeInput } from './merge';
import { type FilePerson, filePeople, internalIdMap, teacherIds } from './roster';

/** Dưới tỷ lệ này = không cùng lớp. Đo trên dữ liệu mô phỏng: đúng lớp ≥ 97%, nhầm lớp ≤ 5% sinh viên. */
const MIN_SHARED_RATIO = 0.5;
/** Ít mục hơn mức này thì không đủ căn cứ để kết luận (VD file tải thử đầu kỳ). */
const MIN_EVIDENCE = 3;

type FileKind = 'backup' | 'attendance' | 'gradebook' | 'logs';

const FILE_LABEL: Record<FileKind, string> = {
  backup: 'sao lưu',
  attendance: 'điểm danh',
  gradebook: 'sổ điểm',
  logs: 'nhật ký',
};

interface Overlap {
  shared: number;
  total: number;
}

interface PairCheck {
  files: readonly [FileKind, FileKind];
  unit: string;
  overlap: Overlap | null;
}

const ratio = (o: Overlap) => o.shared / o.total;

/** Số mục chung trên tập NHỎ hơn: file tải theo nhóm, hoặc khóa dùng lại nhiều kỳ, vẫn tính là khớp. */
function overlapOf(shared: number, sizeA: number, sizeB: number): Overlap | null {
  const total = Math.min(sizeA, sizeB);
  return total < MIN_EVIDENCE ? null : { shared: Math.min(shared, total), total };
}

function better(a: Overlap | null, b: Overlap | null): Overlap | null {
  if (!a || !b) return a ?? b;
  return ratio(b) > ratio(a) ? b : a;
}

/** Thao tác chỉ sinh viên (hoặc người xem khóa) làm — dùng để biết ai có mặt trong nhật ký. */
const STUDENT_KINDS = new Set([
  'course_viewed',
  'module_viewed',
  'attendance_self',
  'assign_submitted',
  'quiz_started',
]);

/** Người có thao tác học trong nhật ký, trừ giảng viên: id Moodle → tên + số thao tác. */
export function logStudents(
  events: readonly LogEvent[],
): Map<number, { name: string; count: number }> {
  const teachers = teacherIds(events);
  const people = new Map<number, { name: string; count: number }>();
  for (const e of events) {
    if (e.actorId === null || teachers.has(e.actorId) || !STUDENT_KINDS.has(e.kind)) continue;
    const p = people.get(e.actorId) ?? { name: e.actorName, count: 0 };
    p.count += 1;
    people.set(e.actorId, p);
  }
  return people;
}

/** Theo MSSV; file thiếu cột mã thì theo họ tên. Lấy cách khớp nhiều hơn để không chặn oan. */
function sharedPeople(a: readonly FilePerson[], b: readonly FilePerson[]): Overlap | null {
  const idA = new Set(a.map((p) => p.id).filter(Boolean));
  const idB = new Set(b.map((p) => p.id).filter(Boolean));
  const byId = overlapOf([...idA].filter((id) => idB.has(id)).length, idA.size, idB.size);
  const namedA = a.filter((p) => p.names.length);
  const namedB = b.filter((p) => p.names.length);
  const namesB = new Set(namedB.flatMap((p) => p.names));
  const sameName = namedA.filter((p) => p.names.some((n) => namesB.has(n))).length;
  return better(byId, overlapOf(sameName, namedA.length, namedB.length));
}

function attendanceInLogs(input: MergeInput, people: readonly FilePerson[]): Overlap | null {
  const { attendance, logs } = input;
  const actors = logStudents(logs.events);
  const { map } = internalIdMap(
    attendance,
    attendance.rows.map((row, i) => ({
      mssv: String(i),
      lastName: people[i]?.lastName ?? '',
      firstName: people[i]?.firstName ?? '',
      attendance: row,
    })),
    logs.events,
    new CheckList(),
  );
  const names = new Set(people.flatMap((p) => p.names));
  const byId = [...actors.keys()].filter((id) => map.has(id)).length;
  const byName = [...actors.values()].filter((p) => names.has(labelKey(p.name))).length;
  return overlapOf(Math.max(byId, byName), actors.size, people.length);
}

function logsInBackup({ logs, backup }: MergeInput): Overlap | null {
  const modules = new Set(backup.modules.map((m) => m.cmid));
  const used = new Set(logs.events.map((e) => e.cmid).filter((c): c is number => c !== null));
  return overlapOf([...used].filter((c) => modules.has(c)).length, used.size, modules.size);
}

function sessionsInBackup({ attendance, backup }: MergeInput): Overlap | null {
  const starts = attendance.sessionStarts.filter((t): t is number => t !== null);
  const shared = starts.filter((t) => backup.sessions.some((s) => Math.abs(s.start - t) <= 60));
  return overlapOf(shared.length, starts.length, backup.sessions.length);
}

/** Chỉ so cột bài: cột điểm danh có ở mọi khóa, cột tổng không có tên trong sao lưu. */
function gradesInBackup({ gradebook, backup }: MergeInput): Overlap | null {
  const named = backup.gradeItems.filter((g) => g.name.trim());
  const namesOf = (attendance: boolean) =>
    new Set(
      named
        .filter((g) => (g.itemModule === 'attendance') === attendance)
        .map((g) => normalizeName(g.name)),
    );
  const items = namesOf(false);
  const attendanceNames = namesOf(true);
  const columns = new Set(
    gradebook.columns
      .map((c) => normalizeName(c.itemName))
      .filter((name) => !attendanceNames.has(name)),
  );
  return overlapOf([...columns].filter((c) => items.has(c)).length, columns.size, items.size);
}

/** File có mặt trong MỌI cặp lệch (chỉ khi có từ 2 cặp lệch) = file bị nhầm. */
function culpritOf(bad: readonly PairCheck[]): FileKind | null {
  if (bad.length < 2) return null;
  const kinds = Object.keys(FILE_LABEL) as FileKind[];
  const common = kinds.filter((k) => bad.every((p) => p.files.includes(k)));
  return common.length === 1 ? (common[0] ?? null) : null;
}

/**
 * Lệch → mục LỖI `FOREIGN_FILE` (lệnh không ghi bộ dữ liệu). `accept` = người chạy đã tự kiểm và
 * vẫn muốn ghép → hạ xuống "Cần xem". Chi tiết chỉ có số đếm, không có tên sinh viên.
 */
export function checkSameCourse(
  input: MergeInput,
  checks: CheckList,
  options: { idColumn?: string; accept?: boolean } = {},
): void {
  const inAttendance = filePeople(input.attendance.rows, options.idColumn);
  const inGradebook = filePeople(input.gradebook.rows);
  const pairs: PairCheck[] = [
    {
      files: ['attendance', 'gradebook'],
      unit: 'sinh viên trùng nhau',
      overlap: sharedPeople(inAttendance, inGradebook),
    },
    {
      files: ['attendance', 'logs'],
      unit: 'sinh viên trùng nhau',
      overlap: attendanceInLogs(input, inAttendance),
    },
    {
      files: ['logs', 'backup'],
      unit: 'hoạt động trùng nhau',
      overlap: logsInBackup(input),
    },
    {
      files: ['attendance', 'backup'],
      unit: 'buổi trùng giờ (nếu đúng file: người tải có đặt múi giờ Việt Nam không?)',
      overlap: sessionsInBackup(input),
    },
    {
      files: ['gradebook', 'backup'],
      unit: 'bài trùng tên',
      overlap: gradesInBackup(input),
    },
  ];
  const bad = pairs.filter((p) => p.overlap && ratio(p.overlap) < MIN_SHARED_RATIO);
  if (!bad.length) return;
  const culprit = culpritOf(bad);
  checks.add(
    options.accept ? 'WARN' : 'ERROR',
    'FOREIGN_FILE',
    'Có file không cùng lớp học phần với các file còn lại',
    [
      culprit
        ? `Nhiều khả năng nhầm file ${FILE_LABEL[culprit]}`
        : 'Chưa rõ nhầm file nào — kiểm lại các file nêu dưới đây',
      ...bad.map(
        ({ files: [a, b], unit, overlap }) =>
          `File ${FILE_LABEL[a]} và ${FILE_LABEL[b]}: chỉ ${overlap?.shared}/${overlap?.total} ${unit}`,
      ),
    ],
  );
}
