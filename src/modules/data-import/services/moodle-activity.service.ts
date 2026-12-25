/**
 * Chi tiết 1 dòng "Vừa diễn ra" (Phase 18b): sinh viên nào đổi dữ liệu gì trên Moodle và dấu hiệu của em
 * ở học phần đó đổi mức ra sao — so lần đánh giá đầu tiên sau khi nhập với lần đánh giá ngay trước. Chỉ
 * đọc, chỉ Admin.
 */
import { In } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { type MoodleChangeItem, MoodleSyncRun } from '@/db/entities/moodle-sync-run.entity';
import { Student } from '@/db/entities/student.entity';
import { User } from '@/db/entities/user.entity';
import { type Severity } from '@/db/enums';
import { AppError } from '@/lib/errors';
import { type ChangeCounts } from '../moodle-presentation';

export interface SignalChangeDto {
  ruleCode: string;
  ruleName: string;
  before: Severity | null;
  after: Severity | null;
  /** Câu mô tả dấu hiệu ở lần đánh giá sau (hết dấu hiệu → câu của lần trước). */
  reason: string;
}

export interface ActivityStudentDto {
  studentId: string;
  fullName: string;
  classId: string | null;
  items: Omit<MoodleChangeItem, 'studentId'>[];
  signals: SignalChangeDto[];
}

export interface MoodleActivityDetailDto {
  sectionCode: string;
  changes: ChangeCounts | null;
  students: ActivityStudentDto[];
  /** Số thay đổi không liệt kê hết (giữ tối đa 50 / lần đọc). */
  hiddenItems: number;
  /** null = chưa có lần đánh giá nào chạy xong sau khi nhập. */
  evaluation: { asOf: string; finishedAt: string; previousAsOf: string | null } | null;
}

interface EvaluationPair {
  id: string;
  asOf: Date;
  finishedAt: Date;
  previousId: string | null;
  previousAsOf: Date | null;
}

/** Lần đánh giá cả học kỳ đầu tiên sau khi đợt nhập xong + lần hoàn tất liền trước nó. */
async function evaluationsAround(termId: string, batchId: string): Promise<EvaluationPair | null> {
  const [row] = await (
    await getDataSource()
  ).query<EvaluationPair[]>(
    `SELECT e.id, e.as_of AS "asOf", e.finished_at AS "finishedAt", p.id AS "previousId",
            p.as_of AS "previousAsOf"
     FROM import_batches b
     JOIN LATERAL (
       SELECT * FROM evaluation_runs x
       WHERE x.term_id = $1 AND x.course_id IS NULL AND x.status = 'COMPLETED'
         AND x.started_at >= b.completed_at
       ORDER BY x.started_at LIMIT 1
     ) e ON true
     LEFT JOIN LATERAL (
       SELECT id, as_of FROM evaluation_runs x
       WHERE x.term_id = $1 AND x.course_id IS NULL AND x.status = 'COMPLETED'
         AND x.started_at < e.started_at
       ORDER BY x.started_at DESC LIMIT 1
     ) p ON true
     WHERE b.id = $2 AND b.status IN ('LOADED', 'RECONCILED')`,
    [termId, batchId],
  );
  return row ?? null;
}

/** Dấu hiệu đổi mức của các sinh viên ở 1 học phần giữa 2 lần đánh giá. */
async function signalChanges(
  pair: EvaluationPair,
  courseId: string,
  studentIds: readonly string[],
): Promise<Map<string, SignalChangeDto[]>> {
  const rows = await (
    await getDataSource()
  ).query<(SignalChangeDto & { studentId: string })[]>(
    `WITH now_t AS (SELECT * FROM rule_triggers WHERE evaluation_run_id = $1 AND scope_id = $3 AND student_id = ANY($4)),
          old_t AS (SELECT * FROM rule_triggers WHERE evaluation_run_id = $2 AND scope_id = $3 AND student_id = ANY($4))
     SELECT COALESCE(n.student_id, o.student_id) AS "studentId",
            COALESCE(n.rule_code, o.rule_code) AS "ruleCode", r.rule_name AS "ruleName",
            o.severity AS before, n.severity AS after, COALESCE(n.reason, o.reason) AS reason
     FROM now_t n
     FULL JOIN old_t o ON o.student_id = n.student_id AND o.rule_code = n.rule_code
     JOIN rules r ON r.rule_code = COALESCE(n.rule_code, o.rule_code)
     WHERE n.severity IS DISTINCT FROM o.severity
     ORDER BY 1, 2`,
    [pair.id, pair.previousId, courseId, studentIds],
  );
  const result = new Map<string, SignalChangeDto[]>();
  for (const { studentId, ...signal } of rows) {
    result.set(studentId, [...(result.get(studentId) ?? []), signal]);
  }
  return result;
}

async function studentInfo(
  ids: readonly string[],
): Promise<Map<string, { fullName: string; classId: string | null }>> {
  if (ids.length === 0) return new Map();
  const ds = await getDataSource();
  const [students, users] = await Promise.all([
    ds.getRepository(Student).find({ where: { studentId: In([...ids]) } }),
    ds.getRepository(User).find({
      select: { userId: true, fullName: true },
      where: { userId: In([...ids]) },
    }),
  ]);
  const names = new Map(users.map((u) => [u.userId, u.fullName]));
  return new Map(
    students.map((s) => [
      s.studentId,
      { fullName: names.get(s.studentId) ?? s.studentId, classId: s.classId },
    ]),
  );
}

export async function getMoodleActivity(
  runId: string,
  sectionCode: string,
): Promise<MoodleActivityDetailDto> {
  const run = await (await getDataSource()).getRepository(MoodleSyncRun).findOneBy({ id: runId });
  const course = run?.stats?.courses.find((c) => c.sectionCode === sectionCode);
  if (!run || !course) throw new AppError('SYNC_NOT_FOUND', 'Không tìm thấy lần đồng bộ.');
  const { items = [], ...counts } = course.changes ?? {};
  const changes = course.changes ? (counts as ChangeCounts) : null;
  const byStudent = new Map<string, Omit<MoodleChangeItem, 'studentId'>[]>();
  for (const { studentId, ...item } of items) {
    byStudent.set(studentId, [...(byStudent.get(studentId) ?? []), item]);
  }
  const ids = [...byStudent.keys()];
  const batchId = run.batchIds[sectionCode];
  const pair = batchId ? await evaluationsAround(run.termId, batchId) : null;
  const [info, signals] = await Promise.all([
    studentInfo(ids),
    pair && ids.length > 0
      ? signalChanges(pair, course.courseId, ids)
      : new Map<string, SignalChangeDto[]>(),
  ]);
  const total = changes
    ? changes.attendance + changes.submissions + changes.attempts + changes.grades
    : 0;
  return {
    sectionCode,
    changes,
    students: ids.map((studentId) => ({
      studentId,
      fullName: info.get(studentId)?.fullName ?? studentId,
      classId: info.get(studentId)?.classId ?? null,
      items: byStudent.get(studentId) ?? [],
      signals: signals.get(studentId) ?? [],
    })),
    hiddenItems: changes?.first ? 0 : Math.max(0, total - items.length),
    evaluation: pair
      ? {
          asOf: pair.asOf.toISOString(),
          finishedAt: pair.finishedAt.toISOString(),
          previousAsOf: pair.previousAsOf?.toISOString() ?? null,
        }
      : null,
  };
}
