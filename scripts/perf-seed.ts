/**
 * npm run perf:seed — sinh dữ liệu GIẢ quy mô lớn để đo hiệu năng (docs/rules/05, Phase 7).
 * CHỈ chạy trên DB riêng (tên DB phải kết thúc bằng `_perf`), VD:
 *   DATABASE_URL=postgresql://…/ewars_perf npm run perf:seed
 * 5.000 sinh viên · 100 lớp · 50 Cố vấn học tập · 40 học phần · 1 học kỳ (8/19 tuần đã học): buổi
 * học, điểm danh từng buổi, bài, tài liệu, truy cập theo ngày. Giá trị "ngẫu nhiên" lấy từ băm mã
 * → chạy lại ra cùng dữ liệu. Không dùng dữ liệu sinh viên thật (docs/rules/04).
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { type EntityManager } from 'typeorm';
import { closeDataSource, getDataSource } from '../src/db/data-source';
import { AdministrativeClass } from '../src/db/entities/administrative-class.entity';
import { Course } from '../src/db/entities/course.entity';
import { ImportBatch } from '../src/db/entities/import-batch.entity';
import { Student } from '../src/db/entities/student.entity';
import { Term } from '../src/db/entities/term.entity';
import { User } from '../src/db/entities/user.entity';
import {
  ImportBatchStatus,
  ImportSource,
  OfficialAcademicStatus,
  UserAccountStatus,
  UserRole,
} from '../src/db/enums';
import { getEnv } from '../src/lib/env';
import { logger } from '../src/lib/logger';
import { PERF } from './perf-config';

const vn = (date: string, time = '08:00:00') => new Date(`${date}T${time}+07:00`);
const pad = (n: number, len: number) => String(n).padStart(len, '0');

async function insertChunked<T extends object>(
  em: EntityManager,
  entity: new () => T,
  rows: T[],
  size = 2000,
): Promise<void> {
  for (let i = 0; i < rows.length; i += size) {
    await em.insert(entity, rows.slice(i, i + size));
  }
}

async function seedIdentity(em: EntityManager) {
  const classCount = PERF.students / PERF.classSize;
  const advisors = Array.from({ length: classCount / 2 }, (_, i) => `PGV${pad(i + 1, 3)}`);
  await insertChunked(
    em,
    User,
    advisors.map((userId) =>
      em.create(User, {
        userId,
        fullName: `Cố vấn ${userId}`,
        role: UserRole.ADVISOR,
        email: `${userId.toLowerCase()}@ctuet.edu.vn`,
        accountStatus: UserAccountStatus.ACTIVE,
        authUserId: null,
      }),
    ),
  );
  const classes = Array.from({ length: classCount }, (_, i) => {
    const departmentId = PERF.departments[i % PERF.departments.length] ?? 'K.CNTT';
    return em.create(AdministrativeClass, {
      classId: `P${pad(i + 1, 3)}2311`,
      className: `Lớp hiệu năng ${i + 1}`,
      departmentId,
      cohortYear: '2023',
      advisorId: advisors[Math.floor(i / 2)] ?? null,
    });
  });
  await insertChunked(em, AdministrativeClass, classes);
  const students = Array.from({ length: PERF.students }, (_, i) => ({
    studentId: `P${pad(i + 1, 6)}`,
    classId: classes[Math.floor(i / PERF.classSize)]?.classId ?? '',
  }));
  await insertChunked(
    em,
    User,
    students.map((s) =>
      em.create(User, {
        userId: s.studentId,
        fullName: `Sinh viên ${s.studentId}`,
        role: UserRole.STUDENT,
        email: `${s.studentId.toLowerCase()}@student.ctuet.edu.vn`,
        accountStatus: UserAccountStatus.ACTIVE,
        authUserId: null,
      }),
    ),
  );
  await insertChunked(
    em,
    Student,
    students.map((s) =>
      em.create(Student, {
        studentId: s.studentId,
        fullName: `Sinh viên ${s.studentId}`,
        classId: s.classId,
        officialAcademicStatus: OfficialAcademicStatus.ACTIVE,
      }),
    ),
  );
  return { classes, students };
}

async function seedTermsAndCourses(em: EntityManager) {
  await em.update(Term, { isCurrent: true }, { isCurrent: false });
  await em.insert(Term, [
    {
      termId: PERF.currentTerm,
      termName: 'Học kỳ 1, 2026–2027 (hiệu năng)',
      academicYear: '2026-2027',
      startDate: vn('2026-08-17', '00:00:00'),
      endDate: vn('2026-12-27', '23:59:59'),
      isCurrent: true,
      closedAt: null,
    },
  ]);
  const courses = Array.from({ length: PERF.courses }, (_, i) =>
    em.create(Course, {
      courseId: `PC${pad(i + 1, 3)}`,
      courseName: `Học phần hiệu năng ${i + 1}`,
      credits: 3,
      theoryPeriods: 30,
      practicePeriods: 30,
    }),
  );
  await insertChunked(em, Course, courses);
}

function batch(em: EntityManager, dataType: string, termId: string): ImportBatch {
  return em.create(ImportBatch, {
    id: randomUUID(),
    dataType,
    termId,
    source: ImportSource.FILE,
    fileName: `perf-${dataType.toLowerCase()}.csv`,
    sourceChecksum: randomUUID().replace(/-/g, ''),
    performedBy: 'ADMIN',
    status: ImportBatchStatus.RECONCILED,
    totalRows: 0,
    successRows: 0,
    errorRows: 0,
    warnings: null,
    summary: null,
    errorMessage: null,
    parentBatchId: null,
    originalFilePath: 'perf/none',
    stagedAt: new Date(),
    loadedAt: new Date(),
    completedAt: new Date(),
  });
}

/** Số "ngẫu nhiên" ổn định trong [0, 1) từ 1 chuỗi (băm md5) — cùng khóa ra cùng số. */
const R = (key: string) =>
  `(('x' || substr(md5(${key}), 1, 8))::bit(32)::bigint & 2147483647) / 2147483648.0`;

/**
 * Dữ liệu học kỳ sinh thẳng bằng SQL (~1,3 triệu dòng). 5 học phần / sinh viên theo lớp; mỗi lớp học
 * phần: 15 buổi / tuần 1 buổi (8 buổi đã học), 6 bài, 15 tài liệu. ~15% sinh viên có xu hướng rủi ro.
 */
async function seedLearningData(em: EntityManager): Promise<Record<string, number>> {
  const b = batch(em, 'COURSE_DATASET', PERF.currentTerm);
  await em.insert(ImportBatch, b);
  const start = `'2026-08-17 08:00+07'::timestamptz`;
  const now = `'2026-10-10 23:00+07'::timestamptz`;
  const steps: [string, string][] = [
    [
      'enrollments',
      `INSERT INTO enrollments (student_id, course_id, term_id, enrollment_status, attempt_number,
         attempt_outcome, first_seen_batch_id, section_code)
       SELECT s.student_id, 'PC' || lpad((((c.n - 1 + k * 7) % ${PERF.courses}) + 1)::text, 3, '0'),
         '${PERF.currentTerm}', 'REGISTERED', 1, 'PENDING', '${b.id}', s.class_id || '-' || k
       FROM students s
       JOIN (SELECT class_id, row_number() OVER (ORDER BY class_id) AS n FROM administrative_classes
             WHERE class_id LIKE 'P%') c ON c.class_id = s.class_id
       CROSS JOIN generate_series(0, ${PERF.coursesPerStudent - 1}) k`,
    ],
    [
      'risky',
      `CREATE TEMP TABLE perf_e ON COMMIT DROP AS
       SELECT e.enrollment_id, e.section_code, ${R("'r' || e.student_id")} < 0.15 AS risky
       FROM enrollments e WHERE e.term_id = '${PERF.currentTerm}'`,
    ],
    [
      'sections',
      `CREATE TEMP TABLE perf_s ON COMMIT DROP AS
       SELECT DISTINCT section_code, course_id, right(section_code, 1)::int AS day
       FROM enrollments WHERE term_id = '${PERF.currentTerm}'`,
    ],
    [
      'section_source_coverages',
      `INSERT INTO section_source_coverages (term_id, course_id, section_code, source, log_from,
         log_until, attendance_exported_at, gradebook_exported_at, import_batch_id)
       SELECT '${PERF.currentTerm}', course_id, section_code, 'MOODLE_WS', ${start}, ${now}, ${now},
         ${now}, '${b.id}' FROM perf_s`,
    ],
    [
      'class_sessions',
      `INSERT INTO class_sessions (term_id, course_id, section_code, session_key, start_at,
         duration_minutes, source_created_at, import_batch_id)
       SELECT '${PERF.currentTerm}', course_id, section_code, 'B' || w,
         ${start} + make_interval(days => 7 * w + day), 150, ${start}, '${b.id}'
       FROM perf_s CROSS JOIN generate_series(0, 14) w`,
    ],
    [
      'session_attendances',
      `INSERT INTO session_attendances (enrollment_id, session_id, mark, raw_acronym, recorded_at,
         import_batch_id)
       SELECT enrollment_id, id, m::attendance_mark, m, start_at + interval '2 hours', '${b.id}'
       FROM (SELECT e.enrollment_id, cs.id, cs.start_at,
               CASE WHEN ${R('e.enrollment_id::text || cs.id')} < CASE WHEN e.risky THEN 0.2 ELSE 0.04 END
                    THEN 'A' ELSE 'P' END AS m
             FROM perf_e e JOIN class_sessions cs ON cs.section_code = e.section_code
             WHERE cs.start_at < ${now}) x`,
    ],
    [
      'lms_activities',
      `INSERT INTO lms_activities (course_id, term_id, section_code, activity_type, activity_key,
         activity_name, due_at, opens_at, added_at, max_score, import_batch_id)
       SELECT course_id, '${PERF.currentTerm}', section_code,
         (CASE WHEN a <= 4 THEN 'QUIZ' ELSE 'ASSIGNMENT' END)::lms_activity_type, 'A' || a, 'Bài ' || a,
         ${start} + make_interval(days => 7 * a + day + 5), ${start} + make_interval(days => 7 * a + day),
         ${start} + make_interval(days => 7 * a + day), 10, '${b.id}'
       FROM perf_s CROSS JOIN generate_series(1, 6) a`,
    ],
    [
      'lms_quiz_attempts',
      `INSERT INTO lms_quiz_attempts (enrollment_id, activity_id, attempt_number, started_at,
         submitted_at, duration_minutes, score, max_score, status, import_batch_id)
       SELECT e.enrollment_id, a.id, 1, a.due_at - interval '20 hours', a.due_at - interval '19 hours',
         20, round((CASE WHEN e.risky THEN 3 ELSE 6 END + 4 * ${R('a.id::text || e.enrollment_id')})::numeric, 1),
         10, 'SUBMITTED', '${b.id}'
       FROM perf_e e JOIN lms_activities a ON a.section_code = e.section_code AND a.activity_type = 'QUIZ'
       WHERE a.due_at < ${now} AND ${R('e.enrollment_id::text || a.id')} < CASE WHEN e.risky THEN 0.65 ELSE 0.95 END`,
    ],
    [
      'lms_assignment_submissions',
      `INSERT INTO lms_assignment_submissions (enrollment_id, activity_id, status, submitted_at,
         first_submitted_at, import_batch_id)
       SELECT enrollment_id, id,
         (CASE WHEN r < late THEN 'LATE' ELSE 'ON_TIME' END)::submission_status, at, at, '${b.id}'
       FROM (SELECT e.enrollment_id, a.id, r.r, l.late,
               a.due_at + CASE WHEN r.r < l.late THEN interval '6 hours' ELSE interval '-10 hours' END AS at
             FROM perf_e e
             JOIN lms_activities a ON a.section_code = e.section_code AND a.activity_type = 'ASSIGNMENT'
             CROSS JOIN LATERAL (SELECT ${R('e.enrollment_id::text || a.id')} AS r) r
             CROSS JOIN LATERAL (SELECT CASE WHEN e.risky THEN 0.2 ELSE 0.04 END AS late) l
             WHERE a.due_at < ${now} AND r.r < CASE WHEN e.risky THEN 0.7 ELSE 0.96 END) x
       WHERE at < ${now}`,
    ],
    [
      'learning_resources',
      `INSERT INTO learning_resources (term_id, course_id, section_code, resource_key, resource_type,
         name, posted_at, import_batch_id)
       SELECT '${PERF.currentTerm}', course_id, section_code, 'T' || w, 'FILE', 'Tài liệu tuần ' || w,
         ${start} + make_interval(days => 7 * (w - 1) + day), '${b.id}'
       FROM perf_s CROSS JOIN generate_series(1, 8) w`,
    ],
    [
      'resource_views',
      `INSERT INTO resource_views (enrollment_id, resource_id, first_viewed_at, import_batch_id)
       SELECT e.enrollment_id, r.id, r.posted_at + interval '30 hours', '${b.id}'
       FROM perf_e e JOIN learning_resources r ON r.section_code = e.section_code
       WHERE r.posted_at + interval '30 hours' < ${now}
         AND ${R('r.id::text || e.enrollment_id')} < CASE WHEN e.risky THEN 0.35 ELSE 0.8 END`,
    ],
    [
      'daily_activities',
      `INSERT INTO daily_activities (enrollment_id, activity_date, learning_actions, course_views,
         attendance_actions, total_events, first_learning_at, last_learning_at, import_batch_id)
       SELECT e.enrollment_id, (cs.start_at + make_interval(days => d))::date, 6, 2, 0, 8,
         cs.start_at + make_interval(days => d), cs.start_at + make_interval(days => d, hours => 2), '${b.id}'
       FROM perf_e e JOIN class_sessions cs ON cs.section_code = e.section_code
       CROSS JOIN unnest(ARRAY[0, 2, 5]) d
       WHERE cs.start_at + make_interval(days => d, hours => 2) < ${now}
         AND ${R('d || e.enrollment_id::text || cs.id')} < CASE WHEN e.risky THEN 0.35 ELSE 0.8 END`,
    ],
  ];
  const counts: Record<string, number> = {};
  for (const [name, sql] of steps) {
    await em.query(sql);
    if (name === 'risky' || name === 'sections') continue;
    const [row] = await em.query<{ n: string }[]>(`SELECT COUNT(*) AS n FROM ${name}`);
    counts[name] = Number(row?.n ?? 0);
  }
  return counts;
}

async function main() {
  getEnv();
  const dbName = new URL(getEnv().DATABASE_URL).pathname.slice(1);
  if (!dbName.endsWith('_perf')) {
    throw new Error(`Chỉ chạy trên DB tên kết thúc bằng _perf (đang trỏ tới "${dbName}").`);
  }
  const ds = await getDataSource();
  if (await ds.getRepository(Term).existsBy({ termId: PERF.currentTerm })) {
    logger.info('dữ liệu hiệu năng đã có — bỏ qua');
    return;
  }
  const started = Date.now();
  const counts = await ds.transaction(async (em) => {
    const { students } = await seedIdentity(em);
    await seedTermsAndCourses(em);
    return { students: students.length, ...(await seedLearningData(em)) };
  });
  // Thống kê cho bộ tối ưu truy vấn — nạp hàng loạt xong autovacuum chưa kịp chạy.
  await ds.query('ANALYZE');
  logger.info({ ...counts, seconds: (Date.now() - started) / 1000 }, 'perf:seed xong');
}

main()
  .catch((error: unknown) => {
    logger.error({ err: error instanceof Error ? error.message : String(error) }, 'perf:seed lỗi');
    process.exitCode = 1;
  })
  .finally(() => void closeDataSource());
