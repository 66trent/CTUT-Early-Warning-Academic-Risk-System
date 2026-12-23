import { In, Not } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { Alert } from '@/db/entities/alert.entity';
import { Enrollment } from '@/db/entities/enrollment.entity';
import { Student } from '@/db/entities/student.entity';
import { Term } from '@/db/entities/term.entity';
import { User } from '@/db/entities/user.entity';
import { AlertStatus, type EnrollmentStatus, Severity, SEVERITY_ORDER } from '@/db/enums';
import {
  type AttendanceThresholdDto,
  type CourseSnapshotDto,
  getStudentSnapshot,
} from '@/modules/rule-engine/services/student-snapshot.service';
import { type SignalSource, sourceOf, STUDENT_SUGGESTIONS } from './alert-presentation';
import { loadCurrentTriggers } from './current-signals';

export interface StudentCourseDto {
  enrollmentId: string;
  enrollmentStatus: EnrollmentStatus;
  courseId: string;
  courseName: string;
  credits: number | null;
  /** Số liệu theo buổi / bài / truy cập tại mốc dữ liệu; NULL khi chưa có số liệu nào. */
  snapshot: CourseSnapshotDto | null;
}

export interface StudentProfileDto {
  studentId: string;
  fullName: string;
  classId: string;
  termId: string;
  termName: string;
  /** Học kỳ đã chốt — không sửa dữ liệu (VD đánh dấu rút học phần) được nữa. */
  termClosed: boolean;
  /** Mốc dữ liệu của số liệu (`week` chỉ có ở học kỳ chạy lại) — số liệu không vượt mốc này. */
  data: { asOf: string; week: number | null } | null;
  /** Vạch cấm thi của luật đang áp dụng. */
  threshold: AttendanceThresholdDto | null;
  courses: StudentCourseDto[];
}

/** Số liệu từng học phần của 1 sinh viên trong học kỳ — cùng phép tính với luật cảnh báo. */
export async function getStudentProfile(
  studentId: string,
  termId: string,
): Promise<StudentProfileDto | null> {
  const ds = await getDataSource();
  const [student, term] = await Promise.all([
    ds.getRepository(Student).findOneBy({ studentId }),
    ds.getRepository(Term).findOneBy({ termId }),
  ]);
  if (!student || !term) return null;
  const [enrollments, snapshot] = await Promise.all([
    ds.getRepository(Enrollment).find({
      where: { studentId, termId },
      relations: { course: true },
      order: { courseId: 'ASC' },
    }),
    getStudentSnapshot(studentId, term),
  ]);
  return {
    studentId,
    fullName: student.fullName,
    classId: student.classId,
    termId,
    termName: term.termName,
    termClosed: term.closedAt !== null,
    data: snapshot ? { asOf: snapshot.asOf, week: snapshot.week } : null,
    threshold: snapshot?.threshold ?? null,
    courses: enrollments.map((e) => ({
      enrollmentId: e.enrollmentId,
      enrollmentStatus: e.enrollmentStatus,
      courseId: e.courseId,
      courseName: e.course?.courseName ?? e.courseId,
      credits: e.course?.credits ?? null,
      snapshot: snapshot?.courses.find((c) => c.enrollmentId === e.enrollmentId) ?? null,
    })),
  };
}

/** Trạng thái cảnh báo sinh viên được thấy — chỉ SAU KHI Cố vấn học tập xác nhận (docs/rules/06). */
export const STUDENT_VISIBLE_STATUSES: readonly AlertStatus[] = [
  AlertStatus.ACKNOWLEDGED,
  AlertStatus.IN_PROGRESS,
  AlertStatus.RESOLVED,
];

export interface StudentOverviewDto {
  profile: StudentProfileDto;
  /** "Cần chú ý" khi có cảnh báo đã xác nhận mức ≥ MEDIUM chưa xử lý xong (docs/rules/07). */
  level: 'NEEDS_ATTENTION' | 'STABLE';
  /** Đã có cảnh báo được Cố vấn học tập xử lý xong trong học kỳ. */
  resolved: boolean;
  /** Các điểm cần chú ý (đã xác nhận, chưa xử lý xong) — không có số điểm rủi ro thô. */
  focus: { source: SignalSource; course: string; detail: string; suggestion: string }[];
  advisor: { fullName: string; email: string } | null;
}

/** Trang "Tình hình học tập của bạn" — gọi SAU assertScope (sinh viên chỉ xem chính mình). */
export async function getStudentOverview(
  studentId: string,
  termId: string,
): Promise<StudentOverviewDto | null> {
  const profile = await getStudentProfile(studentId, termId);
  if (!profile) return null;
  const ds = await getDataSource();
  const [alert, student] = await Promise.all([
    ds.getRepository(Alert).findOne({
      where: { studentId, termId, status: In([...STUDENT_VISIBLE_STATUSES]) },
    }),
    ds.getRepository(Student).findOne({
      where: { studentId },
      relations: { administrativeClass: true },
    }),
  ]);
  const active = alert && alert.status !== AlertStatus.RESOLVED ? alert : null;
  const triggers = active
    ? ((await loadCurrentTriggers(ds.manager, [active])).get(active.alertId) ?? [])
    : [];
  const courseName = new Map(profile.courses.map((c) => [c.courseId, c.courseName]));
  const advisorId = student?.administrativeClass?.advisorId;
  const advisor = advisorId
    ? await ds.getRepository(User).findOne({
        select: { fullName: true, email: true },
        where: { userId: advisorId },
      })
    : null;
  return {
    profile,
    level:
      active && SEVERITY_ORDER.indexOf(active.severity) >= SEVERITY_ORDER.indexOf(Severity.MEDIUM)
        ? 'NEEDS_ATTENTION'
        : 'STABLE',
    resolved: alert?.status === AlertStatus.RESOLVED,
    focus: triggers.map((t) => ({
      source: sourceOf(t.ruleCode),
      course: courseName.get(t.scopeId) ?? 'Cả học kỳ',
      detail: t.reason,
      suggestion: STUDENT_SUGGESTIONS[sourceOf(t.ruleCode)],
    })),
    advisor: advisor ? { fullName: advisor.fullName, email: advisor.email } : null,
  };
}

/** Sinh viên các lớp do Cố vấn học tập phụ trách + cảnh báo học kỳ (nếu có). */
export async function listAdvisorStudents(
  advisorId: string,
  termId: string,
): Promise<
  {
    studentId: string;
    fullName: string;
    classId: string;
    severity: Severity | null;
    status: AlertStatus | null;
  }[]
> {
  const ds = await getDataSource();
  const students = await ds
    .getRepository(Student)
    .createQueryBuilder('s')
    .innerJoin('s.administrativeClass', 'c')
    .where('c.advisorId = :advisorId', { advisorId })
    .orderBy('s.classId')
    .addOrderBy('s.studentId')
    .getMany();
  const alerts = await ds.getRepository(Alert).find({
    where: {
      termId,
      studentId: In(students.map((s) => s.studentId)),
      status: Not(AlertStatus.INVALIDATED),
    },
  });
  const alertOf = new Map(alerts.map((a) => [a.studentId, a]));
  return students.map((s) => ({
    studentId: s.studentId,
    fullName: s.fullName,
    classId: s.classId,
    severity: alertOf.get(s.studentId)?.severity ?? null,
    status: alertOf.get(s.studentId)?.status ?? null,
  }));
}
