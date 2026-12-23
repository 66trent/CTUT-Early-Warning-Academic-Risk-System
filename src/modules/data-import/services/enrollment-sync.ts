import { In } from 'typeorm';
import { type EntityManager } from 'typeorm';
import { Course } from '@/db/entities/course.entity';
import { Enrollment } from '@/db/entities/enrollment.entity';
import { type ImportBatch } from '@/db/entities/import-batch.entity';
import { AttemptOutcome, EnrollmentStatus } from '@/db/enums';
import { type EnrollmentPair, pairKey } from '../types/section-row';

/** Tự tạo `Course` còn thiếu (docs/rules/09). Thiếu tên thì tạm dùng mã học phần, có tên thật thì thay. */
export async function ensureCourses(
  em: EntityManager,
  rows: readonly Pick<EnrollmentPair, 'courseId' | 'courseName'>[],
): Promise<void> {
  const names = new Map<string, string | null>();
  for (const row of rows) {
    if (!names.get(row.courseId)) names.set(row.courseId, row.courseName);
  }
  const existing = await em.find(Course, { where: { courseId: In([...names.keys()]) } });
  const byId = new Map(existing.map((c) => [c.courseId, c]));
  const missing = [...names].filter(([id]) => !byId.has(id));
  if (missing.length > 0) {
    await em
      .createQueryBuilder()
      .insert()
      .into(Course)
      .values(missing.map(([courseId, name]) => ({ courseId, courseName: name ?? courseId })))
      .orIgnore()
      .execute();
  }
  for (const [courseId, name] of names) {
    const course = byId.get(courseId);
    if (course && name && course.courseName === course.courseId) {
      await em.update(Course, { courseId }, { courseName: name });
    }
  }
}

/** Lớp học phần hiện tại của Enrollment = `ma_lop_hoc_phan` của dòng nguồn gần nhất (docs/rules/09). */
async function syncSectionCodes(
  em: EntityManager,
  enrollments: readonly Pick<
    Enrollment,
    'enrollmentId' | 'studentId' | 'courseId' | 'sectionCode'
  >[],
  pairs: readonly EnrollmentPair[],
): Promise<void> {
  const sectionOf = new Map(pairs.map((p) => [pairKey(p), p.sectionCode]));
  for (const e of enrollments) {
    const section = sectionOf.get(pairKey(e));
    if (section && section !== e.sectionCode) {
      await em.update(Enrollment, { enrollmentId: e.enrollmentId }, { sectionCode: section });
    }
  }
}

/**
 * Tìm hoặc tạo `Enrollment` cho các dòng của lô (học kỳ của lô), trong transaction `em`.
 * Trả map `mssv|mã học phần` → enrollmentId. Course/Enrollment là ngoại lệ DUY NHẤT được tự tạo.
 */
export async function ensureEnrollments(
  em: EntityManager,
  batch: ImportBatch,
  rows: readonly EnrollmentPair[],
): Promise<Map<string, string>> {
  const termId = batch.termId ?? '';
  await ensureCourses(em, rows);
  const pairs = [...new Map(rows.map((r) => [pairKey(r), r])).values()];
  const find = () =>
    em.find(Enrollment, {
      select: { enrollmentId: true, studentId: true, courseId: true, sectionCode: true },
      where: {
        termId,
        studentId: In([...new Set(pairs.map((p) => p.studentId))]),
        courseId: In([...new Set(pairs.map((p) => p.courseId))]),
      },
    });
  let found = await find();
  const known = new Set(found.map(pairKey));
  const missing = pairs.filter((p) => !known.has(pairKey(p)));
  if (missing.length > 0) {
    await em
      .createQueryBuilder()
      .insert()
      .into(Enrollment)
      .values(
        missing.map((p) => ({
          studentId: p.studentId,
          courseId: p.courseId,
          termId,
          enrollmentStatus: EnrollmentStatus.REGISTERED,
          attemptNumber: 1,
          attemptOutcome: AttemptOutcome.PENDING,
          sectionCode: p.sectionCode,
          firstSeenBatchId: batch.id,
        })),
      )
      .orIgnore()
      .execute();
    found = await find();
  }
  await syncSectionCodes(em, found, pairs);
  return new Map(found.map((e) => [pairKey(e), e.enrollmentId]));
}

/**
 * Hoàn tác: xóa `Enrollment` do lô tạo mà không còn dữ liệu nguồn nào (docs/rules/12).
 */
export async function deleteOrphanEnrollments(em: EntityManager, batchId: string): Promise<void> {
  await em.query(
    `DELETE FROM enrollments e
      WHERE e.first_seen_batch_id = $1
        AND NOT EXISTS (SELECT 1 FROM lms_quiz_attempts q WHERE q.enrollment_id = e.enrollment_id)
        AND NOT EXISTS (SELECT 1 FROM lms_assignment_submissions s WHERE s.enrollment_id = e.enrollment_id)
        AND NOT EXISTS (SELECT 1 FROM session_attendances sa WHERE sa.enrollment_id = e.enrollment_id)
        AND NOT EXISTS (SELECT 1 FROM section_group_members gm WHERE gm.enrollment_id = e.enrollment_id)
        AND NOT EXISTS (SELECT 1 FROM content_audiences ca WHERE ca.enrollment_id = e.enrollment_id)
        AND NOT EXISTS (SELECT 1 FROM lms_due_overrides o WHERE o.enrollment_id = e.enrollment_id)
        AND NOT EXISTS (SELECT 1 FROM lms_grades g WHERE g.enrollment_id = e.enrollment_id)
        AND NOT EXISTS (SELECT 1 FROM resource_views v WHERE v.enrollment_id = e.enrollment_id)
        AND NOT EXISTS (SELECT 1 FROM daily_activities d WHERE d.enrollment_id = e.enrollment_id)`,
    [batchId],
  );
}
