import { In, IsNull, Not, type EntityManager } from 'typeorm';
import { ClassSession } from '@/db/entities/class-session.entity';
import { ContentAudience } from '@/db/entities/content-audience.entity';
import { Course } from '@/db/entities/course.entity';
import { DailyActivity } from '@/db/entities/daily-activity.entity';
import { Enrollment } from '@/db/entities/enrollment.entity';
import { LearningResource } from '@/db/entities/learning-resource.entity';
import { LmsActivity } from '@/db/entities/lms-activity.entity';
import { LmsAssignmentSubmission } from '@/db/entities/lms-assignment-submission.entity';
import { LmsDueOverride } from '@/db/entities/lms-due-override.entity';
import { LmsGrade } from '@/db/entities/lms-grade.entity';
import { LmsQuizAttempt } from '@/db/entities/lms-quiz-attempt.entity';
import { ResourceView } from '@/db/entities/resource-view.entity';
import { SectionGroupMember } from '@/db/entities/section-group-member.entity';
import { SectionGroup } from '@/db/entities/section-group.entity';
import { SectionSourceCoverage } from '@/db/entities/section-source-coverage.entity';
import { SessionAttendance } from '@/db/entities/session-attendance.entity';
import { type Term } from '@/db/entities/term.entity';
import { EnrollmentStatus } from '@/db/enums';
import {
  type ActivityInput,
  type AttemptInput,
  type AudienceInput,
  type EnrollmentInput,
  type SectionFacts,
  type SectionInput,
  type SectionMemberInput,
  type StudentInput,
} from '../evaluator/types';

/**
 * Nạp dữ liệu (bảng theo buổi / bài / ngày) cho evaluator thuần.
 * - Theo LỚP HỌC PHẦN (1 lần / lần chạy): buổi, điểm danh, bài, tài liệu, nhóm, lượt làm trắc
 *   nghiệm của cả lớp (cần cho hạn suy ra + trung vị thời gian làm), phủ nguồn.
 * - Theo LÔ SINH VIÊN (docs/rules/05): nộp bài, điểm, gia hạn cá nhân, mở tài liệu, truy cập ngày.
 * Lọc theo thời điểm (asOf) làm ở evaluator — chống rò rỉ thời gian ở 1 chỗ duy nhất.
 */

/** Sinh viên có Enrollment trong học kỳ (tùy chọn 1 học phần), sắp theo mã. */
export async function listTermStudents(
  em: EntityManager,
  termId: string,
  courseId: string | null,
): Promise<string[]> {
  const qb = em
    .createQueryBuilder(Enrollment, 'e')
    .select('DISTINCT e.studentId', 'studentId')
    .where('e.termId = :termId', { termId })
    .orderBy('"studentId"');
  if (courseId) qb.andWhere('e.courseId = :courseId', { courseId });
  const rows = await qb.getRawMany<{ studentId: string }>();
  return rows.map((r) => r.studentId);
}

/** Khóa lớp học phần trong 1 học kỳ. */
export const sectionKeyOf = (courseId: string, sectionCode: string) => `${courseId}|${sectionCode}`;

/** Phạm vi đọc: cả học kỳ (`sectionCodes` NULL) hoặc chỉ vài lớp học phần (hồ sơ 1 sinh viên). */
interface Scope {
  termId: string;
  sectionCodes: string[] | null;
}

/** Điều kiện SQL của phạm vi trên các bảng có `term_id`, `section_code` (alias trong QueryBuilder). */
const inScope = (scope: Scope, alias: string) =>
  scope.sectionCodes
    ? `${alias}.termId = :termId AND ${alias}.sectionCode IN (:...sectionCodes)`
    : `${alias}.termId = :termId`;

/** Cùng phạm vi, dạng `find({ where })`. */
const whereScope = ({ termId, sectionCodes }: Scope) =>
  sectionCodes ? { termId, sectionCode: In(sectionCodes) } : { termId };

interface AudienceRows {
  groups: Map<string, string[]>;
  enrollments: Map<string, string[]>;
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

async function loadAudiences(em: EntityManager, scope: Scope) {
  const rows = await em
    .createQueryBuilder(ContentAudience, 'a')
    .leftJoin(LmsActivity, 'act', 'act.id = a.activityId')
    .leftJoin(LearningResource, 'res', 'res.id = a.resourceId')
    .select(['a.activityId', 'a.resourceId', 'a.groupId', 'a.enrollmentId'])
    .where(`((${inScope(scope, 'act')}) OR (${inScope(scope, 'res')}))`, scope)
    .getMany();
  const activity: AudienceRows = { groups: new Map(), enrollments: new Map() };
  const resource: AudienceRows = { groups: new Map(), enrollments: new Map() };
  for (const row of rows) {
    const [target, id] = row.activityId
      ? [activity, row.activityId]
      : [resource, row.resourceId ?? ''];
    if (row.groupId) push(target.groups, id, row.groupId);
    if (row.enrollmentId) push(target.enrollments, id, row.enrollmentId);
  }
  return { activity, resource };
}

const audienceOf = (rows: AudienceRows, id: string, restricted: boolean): AudienceInput => ({
  restricted,
  groupIds: rows.groups.get(id) ?? [],
  enrollmentIds: rows.enrollments.get(id) ?? [],
});

/** Lớp học phần của học kỳ = cặp (học phần, mã lớp học phần) có Enrollment. NULL = mọi học phần. */
async function listSections(
  em: EntityManager,
  termId: string,
  courseIds: readonly string[] | null,
  sectionCodes: readonly string[] | null,
) {
  const qb = em
    .createQueryBuilder(Enrollment, 'e')
    .innerJoin(Course, 'c', 'c.courseId = e.courseId')
    .select('e.courseId', 'courseId')
    .addSelect('e.sectionCode', 'sectionCode')
    .addSelect('c.courseName', 'courseName')
    .where('e.termId = :termId', { termId })
    .andWhere('e.sectionCode IS NOT NULL')
    .groupBy('e.courseId')
    .addGroupBy('e.sectionCode')
    .addGroupBy('c.courseName')
    .orderBy('e.courseId')
    .addOrderBy('e.sectionCode');
  if (courseIds) qb.andWhere('e.courseId IN (:...courseIds)', { courseIds });
  if (sectionCodes) qb.andWhere('e.sectionCode IN (:...sectionCodes)', { sectionCodes });
  return qb.getRawMany<{ courseId: string; sectionCode: string; courseName: string }>();
}

/** Nhóm của từng Enrollment trong học kỳ. */
async function loadMemberships(em: EntityManager, scope: Scope) {
  const rows = await em
    .createQueryBuilder(SectionGroupMember, 'm')
    .innerJoin(SectionGroup, 'g', 'g.id = m.groupId')
    .select(['m.groupId', 'm.enrollmentId'])
    .where(inScope(scope, 'g'), scope)
    .getMany();
  const byEnrollment = new Map<string, string[]>();
  for (const row of rows) push(byEnrollment, row.enrollmentId, row.groupId);
  return byEnrollment;
}

/** Lượt làm trắc nghiệm của mọi Enrollment trong học kỳ (theo Enrollment). */
async function loadAttempts(em: EntityManager, scope: Scope) {
  const rows = await em
    .createQueryBuilder(LmsQuizAttempt, 'q')
    .innerJoin(Enrollment, 'e', 'e.enrollmentId = q.enrollmentId')
    .select(['q.enrollmentId', 'q.activityId', 'q.attemptNumber', 'q.startedAt', 'q.submittedAt'])
    .where(inScope(scope, 'e'), scope)
    .getMany();
  const byEnrollment = new Map<string, AttemptInput[]>();
  for (const q of rows) {
    push(byEnrollment, q.enrollmentId, {
      activityId: q.activityId,
      attemptNumber: q.attemptNumber,
      startedAt: q.startedAt,
      submittedAt: q.submittedAt,
    });
  }
  return byEnrollment;
}

/** Lần nộp đầu (không có thì lần sửa cuối) của mọi nộp bài trong học kỳ — để nhận ra bài nghi lỗi. */
async function loadMemberSubmissions(em: EntityManager, scope: Scope) {
  const rows = await em
    .createQueryBuilder(LmsAssignmentSubmission, 's')
    .innerJoin(Enrollment, 'e', 'e.enrollmentId = s.enrollmentId')
    .select(['s.enrollmentId', 's.activityId', 's.submittedAt', 's.firstSubmittedAt'])
    .where(inScope(scope, 'e'), scope)
    .andWhere('(s.submittedAt IS NOT NULL OR s.firstSubmittedAt IS NOT NULL)')
    .getMany();
  const byEnrollment = new Map<string, SectionMemberInput['submissions'][number][]>();
  for (const s of rows) {
    const at = s.firstSubmittedAt ?? s.submittedAt;
    if (at) push(byEnrollment, s.enrollmentId, { activityId: s.activityId, submittedAt: at });
  }
  return byEnrollment;
}

/** Số liệu chất lượng theo lớp học phần (chỉ để báo, luật không dùng). */
async function loadQualityCounts(em: EntityManager, scope: Scope) {
  const count = async (qb: ReturnType<EntityManager['createQueryBuilder']>) =>
    new Map(
      (
        await qb
          .select('act.courseId', 'courseId')
          .addSelect('act.sectionCode', 'sectionCode')
          .addSelect('COUNT(*)::int', 'n')
          .groupBy('act.courseId')
          .addGroupBy('act.sectionCode')
          .getRawMany<{ courseId: string; sectionCode: string; n: number }>()
      ).map((r) => [sectionKeyOf(r.courseId, r.sectionCode), Number(r.n)]),
    );
  const grades = () =>
    em
      .createQueryBuilder(LmsGrade, 'g')
      .innerJoin(LmsActivity, 'act', 'act.id = g.activityId')
      .where(inScope(scope, 'act'), scope);
  return {
    gradeTimeUnknown: await count(grades().andWhere('g.gradedAt IS NULL')),
    maxScoreMissing: await count(
      grades().andWhere('g.maxScore IS NULL').andWhere('act.maxScore IS NULL'),
    ),
    overrideTimeUnknown: await count(
      em
        .createQueryBuilder(LmsDueOverride, 'o')
        .innerJoin(LmsActivity, 'act', 'act.id = o.activityId')
        .where(inScope(scope, 'act'), scope)
        .andWhere('o.setAt IS NULL'),
    ),
  };
}

/** Ngày có thao tác học của từng lớp học phần (ít nhất 1 thành viên), kèm lúc học sớm nhất. */
async function loadClassLearning(em: EntityManager, scope: Scope) {
  const rows = await em
    .createQueryBuilder(DailyActivity, 'd')
    .innerJoin(Enrollment, 'e', 'e.enrollmentId = d.enrollmentId')
    .select('e.courseId', 'courseId')
    .addSelect('e.sectionCode', 'sectionCode')
    .addSelect("to_char(d.activityDate, 'YYYY-MM-DD')", 'activityDate')
    .addSelect('MIN(d.firstLearningAt)', 'firstLearningAt')
    .where(inScope(scope, 'e'), scope)
    .andWhere('e.sectionCode IS NOT NULL')
    .andWhere('d.learningActions > 0')
    .groupBy('e.courseId')
    .addGroupBy('e.sectionCode')
    .addGroupBy('d.activityDate')
    .getRawMany<{
      courseId: string;
      sectionCode: string;
      activityDate: string;
      firstLearningAt: Date | null;
    }>();
  const bySection = new Map<string, SectionInput['classLearning'][number][]>();
  for (const r of rows) {
    push(bySection, sectionKeyOf(r.courseId, r.sectionCode), {
      activityDate: r.activityDate,
      firstLearningAt: r.firstLearningAt,
    });
  }
  return bySection;
}

async function loadSessionData(em: EntityManager, scope: Scope) {
  const sessions = await em.find(ClassSession, {
    select: {
      id: true,
      courseId: true,
      sectionCode: true,
      sessionKey: true,
      startAt: true,
      durationMinutes: true,
      groupId: true,
      sourceCreatedAt: true,
    },
    where: whereScope(scope),
    order: { startAt: 'ASC', sessionKey: 'ASC' },
  });
  const marks = await em
    .createQueryBuilder(SessionAttendance, 'm')
    .innerJoin(ClassSession, 's', 's.id = m.sessionId')
    .select(['m.enrollmentId', 'm.sessionId', 'm.mark', 'm.recordedAt'])
    .where(inScope(scope, 's'), scope)
    .getMany();
  const sectionOfSession = new Map(
    sessions.map((s) => [s.id, sectionKeyOf(s.courseId, s.sectionCode)]),
  );
  return { sessions, marks, sectionOfSession };
}

async function loadActivities(em: EntityManager, scope: Scope, audiences: AudienceRows) {
  const [activities, groupOverrides] = await Promise.all([
    em.find(LmsActivity, { where: whereScope(scope), order: { activityKey: 'ASC' } }),
    em
      .createQueryBuilder(LmsDueOverride, 'o')
      .innerJoin(LmsActivity, 'act', 'act.id = o.activityId')
      .select(['o.activityId', 'o.groupId', 'o.dueAt', 'o.setAt'])
      .where(inScope(scope, 'act'), scope)
      .andWhere('o.groupId IS NOT NULL')
      .getMany(),
  ]);
  const overrides = new Map<string, ActivityInput['groupOverrides'][number][]>();
  for (const o of groupOverrides) {
    push(overrides, o.activityId, { groupId: o.groupId ?? '', dueAt: o.dueAt, setAt: o.setAt });
  }
  return activities.map((a) => ({
    key: sectionKeyOf(a.courseId, a.sectionCode),
    input: {
      ...audienceOf(audiences, a.id, a.restricted),
      activityId: a.id,
      activityKey: a.activityKey,
      activityType: a.activityType,
      name: a.activityName,
      dueAt: a.dueAt,
      opensAt: a.opensAt,
      addedAt: a.addedAt,
      maxScore: a.maxScore,
      groupOverrides: overrides.get(a.id) ?? [],
    } satisfies ActivityInput,
  }));
}

/**
 * Dữ liệu cấp lớp học phần của học kỳ — chỉ các học phần `courseIds` và lớp học phần `sectionCodes`
 * (NULL = tất cả). Có giới hạn → chỉ đọc đúng các lớp đó, không quét cả học kỳ.
 */
export async function loadSectionInputs(
  em: EntityManager,
  term: Term,
  courseIds: readonly string[] | null,
  sectionCodes: readonly string[] | null = null,
): Promise<SectionInput[]> {
  const termId = term.termId;
  if (courseIds?.length === 0 || sectionCodes?.length === 0) return [];
  const sections = await listSections(em, termId, courseIds, sectionCodes);
  if (sections.length === 0) return [];
  const scope: Scope = {
    termId,
    sectionCodes: courseIds || sectionCodes ? sections.map((s) => s.sectionCode) : null,
  };
  const audiences = await loadAudiences(em, scope);
  const classLearning = await loadClassLearning(em, scope);
  const [
    sessionData,
    activities,
    resources,
    members,
    memberships,
    attempts,
    submissions,
    coverages,
    quality,
  ] = await Promise.all([
    loadSessionData(em, scope),
    loadActivities(em, scope, audiences.activity),
    em.find(LearningResource, { where: whereScope(scope), order: { postedAt: 'ASC' } }),
    em.find(Enrollment, {
      select: {
        enrollmentId: true,
        courseId: true,
        sectionCode: true,
        enrollmentStatus: true,
        enrolledAt: true,
      },
      where: { sectionCode: Not(IsNull()), ...whereScope(scope) },
    }),
    loadMemberships(em, scope),
    loadAttempts(em, scope),
    loadMemberSubmissions(em, scope),
    em.find(SectionSourceCoverage, { where: whereScope(scope) }),
    loadQualityCounts(em, scope),
  ]);
  const { sessions, marks, sectionOfSession } = sessionData;
  const bySection = <T>(rows: readonly T[], keyOf: (row: T) => string) => {
    const map = new Map<string, T[]>();
    for (const row of rows) push(map, keyOf(row), row);
    return map;
  };
  const keyOfRow = (r: { courseId: string; sectionCode: string | null }) =>
    sectionKeyOf(r.courseId, r.sectionCode ?? '');
  const sessionsBy = bySection(sessions, keyOfRow);
  const marksBy = bySection(marks, (m) => sectionOfSession.get(m.sessionId) ?? '');
  const activitiesBy = bySection(activities, (a) => a.key);
  const resourcesBy = bySection(resources, keyOfRow);
  const membersBy = bySection(members, keyOfRow);
  const coverageBy = bySection(coverages, keyOfRow);

  return sections.map(({ courseId: cid, sectionCode, courseName }) => {
    const key = sectionKeyOf(cid, sectionCode);
    const coverage = coverageBy.get(key)?.[0];
    return {
      termId,
      courseId: cid,
      courseName,
      sectionCode,
      termStart: term.startDate,
      sessions: (sessionsBy.get(key) ?? []).map((s) => ({
        sessionId: s.id,
        sessionKey: s.sessionKey,
        startAt: s.startAt,
        durationMinutes: s.durationMinutes,
        groupId: s.groupId,
        sourceCreatedAt: s.sourceCreatedAt,
      })),
      marks: (marksBy.get(key) ?? []).map((m) => ({
        enrollmentId: m.enrollmentId,
        sessionId: m.sessionId,
        mark: m.mark,
        recordedAt: m.recordedAt,
      })),
      activities: (activitiesBy.get(key) ?? []).map((a) => a.input),
      resources: (resourcesBy.get(key) ?? []).map((r) => ({
        ...audienceOf(audiences.resource, r.id, r.restricted),
        resourceId: r.id,
        name: r.name,
        postedAt: r.postedAt,
      })),
      members: (membersBy.get(key) ?? []).map((e) => ({
        enrollmentId: e.enrollmentId,
        withdrawn: e.enrollmentStatus === EnrollmentStatus.WITHDRAWN,
        enrolledAt: e.enrolledAt,
        groupIds: memberships.get(e.enrollmentId) ?? [],
        attempts: attempts.get(e.enrollmentId) ?? [],
        submissions: submissions.get(e.enrollmentId) ?? [],
      })),
      coverage: coverage
        ? { logUntil: coverage.logUntil, plannedActivityCount: coverage.plannedActivityCount }
        : null,
      classLearning: classLearning.get(key) ?? [],
      quality: {
        gradeTimeUnknown: quality.gradeTimeUnknown.get(key) ?? 0,
        overrideTimeUnknown: quality.overrideTimeUnknown.get(key) ?? 0,
        maxScoreMissing: quality.maxScoreMissing.get(key) ?? 0,
      },
    } satisfies SectionInput;
  });
}

/** Dữ liệu riêng của 1 lô sinh viên — mọi Enrollment của học kỳ (cả học phần chưa có lớp). */
export async function loadStudentInputs(
  em: EntityManager,
  termId: string,
  studentIds: string[],
  sections: ReadonlyMap<string, SectionFacts>,
): Promise<StudentInput[]> {
  if (studentIds.length === 0) return [];
  const enrollments = await em.find(Enrollment, {
    where: { termId, studentId: In(studentIds) },
    relations: { course: true },
    order: { courseId: 'ASC' },
  });
  const ids = enrollments.map((e) => e.enrollmentId);
  const where = { enrollmentId: In(ids) };
  const [submissions, grades, overrides, views, daily] = ids.length
    ? await Promise.all([
        em.find(LmsAssignmentSubmission, { where }),
        em.find(LmsGrade, { where }),
        em.find(LmsDueOverride, { where }),
        em.find(ResourceView, { where }),
        em.find(DailyActivity, { where }),
      ])
    : [[], [], [], [], []];
  const by = <T extends { enrollmentId: string | null }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const row of rows) if (row.enrollmentId) push(map, row.enrollmentId, row);
    return map;
  };
  const [subBy, gradeBy, overrideBy, viewBy, dailyBy] = [
    by(submissions),
    by(grades),
    by(overrides),
    by(views),
    by(daily),
  ];

  const byStudent = new Map<string, EnrollmentInput[]>();
  for (const e of enrollments) {
    const section = e.sectionCode
      ? (sections.get(sectionKeyOf(e.courseId, e.sectionCode)) ?? null)
      : null;
    const member = section?.input.members.find((m) => m.enrollmentId === e.enrollmentId);
    push(byStudent, e.studentId, {
      enrollmentId: e.enrollmentId,
      courseId: e.courseId,
      courseName: e.course?.courseName ?? e.courseId,
      withdrawn: e.enrollmentStatus === EnrollmentStatus.WITHDRAWN,
      enrolledAt: e.enrolledAt,
      groupIds: member?.groupIds ?? [],
      section,
      attempts: member?.attempts ?? [],
      submissions: (subBy.get(e.enrollmentId) ?? []).map((s) => ({
        activityId: s.activityId,
        submittedAt: s.submittedAt,
        firstSubmittedAt: s.firstSubmittedAt,
      })),
      grades: (gradeBy.get(e.enrollmentId) ?? []).map((g) => ({
        activityId: g.activityId,
        score: g.score,
        maxScore: g.maxScore,
        gradedAt: g.gradedAt,
      })),
      personalOverrides: (overrideBy.get(e.enrollmentId) ?? []).map((o) => ({
        activityId: o.activityId,
        dueAt: o.dueAt,
        setAt: o.setAt,
      })),
      views: (viewBy.get(e.enrollmentId) ?? []).map((v) => ({
        resourceId: v.resourceId,
        firstViewedAt: v.firstViewedAt,
      })),
      daily: (dailyBy.get(e.enrollmentId) ?? []).map((d) => ({
        activityDate: d.activityDate,
        learningActions: d.learningActions,
        lastLearningAt: d.lastLearningAt,
      })),
    });
  }
  return studentIds.map((studentId) => ({
    studentId,
    termId,
    enrollments: byStudent.get(studentId) ?? [],
  }));
}
