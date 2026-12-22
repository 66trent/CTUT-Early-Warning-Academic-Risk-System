import { expect } from 'vitest';
import { type DataSource } from 'typeorm';
import { AdministrativeClass } from '@/db/entities/administrative-class.entity';
import { Term } from '@/db/entities/term.entity';
import { User } from '@/db/entities/user.entity';
import { EvaluationTrigger, Severity, UserAccountStatus, UserRole } from '@/db/enums';
import { type ImportFileInput } from '@/modules/data-import/services/import-batch.service';
import {
  processEvaluationRun,
  requestEvaluation,
} from '@/modules/rule-engine/services/evaluation-run.service';
import { cleanupIdentityFixtures } from './identity-fixtures';
import {
  cleanupImportBatches,
  confirmAndLoad,
  IMPORT_ACTOR,
  loadDataset,
  noEnqueue,
  TEST_CLASSES,
  testStudentsCsv,
  uploadAndValidate,
} from './import-helpers';
import {
  buildSection,
  sectionFiles,
  type SectionSpec,
  type StudentSpec,
  type WorkSpec,
} from './section-dataset';

/** Học kỳ + CVHT thử dùng chung cho test tính năng (dữ liệu: `SECTIONS`). */
export const DEMO = {
  hk1: 'TSTHK1_25',
  /** CVHT của lớp TSTK2411 (20 sinh viên) và TSTH2411 (chưa có sinh viên). */
  advisorA: 'TSTGV001',
  advisorB: 'TSTGV002',
} as const;

export const vn = (date: string, time = '00:00:00') => new Date(`${date}T${time}+07:00`);
export const endOf = (date: string) => vn(date, '23:59:59');

export async function cleanupDemo(ds: DataSource): Promise<void> {
  await cleanupImportBatches(ds);
  await ds.query(`DELETE FROM lms_activities WHERE course_id LIKE 'TST%'`);
  await ds.query(`DELETE FROM enrollments WHERE student_id LIKE 'TST%'`);
  await ds.query(`DELETE FROM courses WHERE course_id LIKE 'TST%'`);
  await cleanupIdentityFixtures(ds);
  await ds.query(`DELETE FROM administrative_classes WHERE class_id LIKE 'TST%'`);
  await ds.query(`DELETE FROM users WHERE user_id IN ($1, $2)`, [DEMO.advisorA, DEMO.advisorB]);
  await ds.query(`DELETE FROM terms WHERE term_id LIKE 'TST%'`);
}

/** MSSV thử số `n` (901–920). */
export const sv = (n: number) => `TSTK2411${n}`;
/** Mã học phần tự suy từ mã lớp học phần (bỏ 2 số cuối). */
export const LOG = 'TST0102408';
export const NNLT = 'TST0102394';
export const CSDL = 'TST0102410';

const everyone = (special: Readonly<Record<number, StudentSpec>>): Record<string, StudentSpec> =>
  Object.fromEntries(
    Array.from({ length: 20 }, (_, i) => [sv(901 + i), special[901 + i] ?? {}] as const),
  );
const works = (type: WorkSpec['type'], prefix: string, days: readonly string[]): WorkSpec[] =>
  days.map((d, i) => ({ name: `${prefix} ${i + 1}`, type, due: `2025-${d}T23:59` }));

/**
 * 3 học phần của học kỳ thử, tính tới 10/10/2025 (8 buổi đã điểm danh mỗi học phần). Kết quả tính
 * tay theo docs/rules/08, ngưỡng mặc định — bảng `EXPECTED_1010`:
 * - Logic học: 10 buổi, 4 trắc nghiệm · Ngôn ngữ lập trình 1: 15 buổi, 5 bài nộp (bài 5 hạn 14/10) ·
 *   Cơ sở dữ liệu: 15 buổi, 3 bài nộp, có nhật ký truy cập.
 */
export const SECTIONS: Readonly<Record<'log' | 'nnlt' | 'csdl', SectionSpec>> = {
  log: {
    code: 'TST010240802',
    name: 'Logic học',
    firstSession: '2025-08-20T07:00',
    sessionCount: 10,
    taken: 8,
    works: works('QUIZ', 'Trắc nghiệm', ['09-14', '09-21', '09-28', '10-05']),
    students: everyone({
      902: { marks: 'PPPAPPPP' },
      905: { works: '---Y' },
      906: { score: 4 },
      907: { score: 5 },
      911: { marks: 'PPPPEPPP' },
      913: { marks: 'AAPPAPPP' },
    }),
  },
  nnlt: {
    code: 'TST010239401',
    name: 'Ngôn ngữ lập trình 1',
    firstSession: '2025-08-21T07:00',
    sessionCount: 15,
    taken: 8,
    works: works('ASSIGNMENT', 'Thực hành', ['09-10', '09-17', '09-24', '10-01', '10-14']),
    students: everyone({
      903: { marks: 'PPAPPAAA' },
      904: { marks: 'PAPAPAPP' },
      907: { marks: 'PPPAPPPP' },
      908: { works: '---YY' },
      909: { works: 'LLYYY' },
      912: { works: '-YYY-' },
    }),
  },
  csdl: {
    code: 'TST010241001',
    name: 'Cơ sở dữ liệu',
    firstSession: '2025-08-22T07:00',
    sessionCount: 15,
    taken: 8,
    works: works('ASSIGNMENT', 'Bài tập', ['09-19', '09-26', '10-03']),
    logsUntil: '2025-10-18',
    students: everyone({
      910: { marks: 'PAPPAPPP', works: '--Y' },
      911: { works: 'LLY' },
      914: { learnedSessions: 6 },
      920: { marks: 'PPPEPPPP' },
    }),
  },
};

/** Dấu hiệu mong đợi ở mốc 10/10: sinh viên → học phần → luật và mức. */
export const EXPECTED_1010: readonly (readonly [number, string, string, Severity])[] = [
  // Vắng 1/10 buổi = đúng 10%.
  [902, LOG, 'ATT-01', Severity.MEDIUM],
  // Vắng 4/15 = 26,7%, 3 buổi gần nhất liên tiếp (đã vượt ngưỡng nên không xét ATT-05).
  [903, NNLT, 'ATT-01', Severity.CRITICAL],
  [903, NNLT, 'ATT-04', Severity.HIGH],
  // Vắng 3/15 = đúng 20%; 3/8 buổi đã học > 20%.
  [904, NNLT, 'ATT-01', Severity.HIGH],
  [904, NNLT, 'ATT-05', Severity.HIGH],
  // Bỏ 3/4 bài, đã nộp bài gần nhất nên không phải bỏ liên tiếp.
  [905, LOG, 'LMS-05', Severity.HIGH],
  // 3 bài gần nhất 4/10; sinh viên 907 đúng 5/10 nên không báo.
  [906, LOG, 'LMS-02', Severity.MEDIUM],
  [908, NNLT, 'LMS-05', Severity.HIGH],
  // Nộp trễ 2/4 bài.
  [909, NNLT, 'LMS-04', Severity.LOW],
  // Vắng 2/15 = 13,3%, 2/8 buổi đã học = 25%; bỏ 2/3 bài.
  [910, CSDL, 'ATT-01', Severity.MEDIUM],
  [910, CSDL, 'ATT-05', Severity.HIGH],
  [910, CSDL, 'LMS-05', Severity.MEDIUM],
  [910, CSDL, 'COMB-01', Severity.HIGH],
  // Vắng có phép 1/10; nộp trễ 2/3 bài.
  [911, LOG, 'ATT-01', Severity.MEDIUM],
  [911, CSDL, 'LMS-04', Severity.LOW],
  // Vắng 3/10 = 30%.
  [913, LOG, 'ATT-01', Severity.CRITICAL],
  // Lần học gần nhất ở buổi 6 (26/09), đã qua buổi 03/10 và 10/10.
  [914, CSDL, 'ENG-01', Severity.MEDIUM],
];

/** File của 1 lớp học phần (sửa 1 phần mô tả khi cần). */
export function filesOf(spec: SectionSpec): ImportFileInput[] {
  return sectionFiles(spec.code, buildSection(spec));
}

/** Tạo CVHT, lớp, học kỳ thử, 20 sinh viên rồi nạp 3 lớp học phần trong 1 đợt nhập. */
export async function setupDemo(ds: DataSource): Promise<void> {
  await cleanupDemo(ds);
  await ds.getRepository(User).insert(
    [DEMO.advisorA, DEMO.advisorB].map((userId) => ({
      userId,
      fullName: `Cố vấn ${userId}`,
      email: `${userId.toLowerCase()}@ctuet.edu.vn`,
      role: UserRole.ADVISOR,
      accountStatus: UserAccountStatus.ACTIVE,
      authUserId: null,
    })),
  );
  await ds.getRepository(AdministrativeClass).insert(
    TEST_CLASSES.map((classId, i) => ({
      classId,
      className: `Lớp thử ${classId}`,
      departmentId: 'K.CNTT',
      cohortYear: '2024',
      advisorId: i === 0 ? DEMO.advisorA : DEMO.advisorB,
    })),
  );
  const term = (termId: string, start: string, end: string) => ({
    termId,
    termName: `Học kỳ thử ${termId}`,
    academicYear: '2025-2026',
    startDate: vn(start),
    endDate: vn(end, '23:59:59'),
    isCurrent: false,
  });
  await ds.getRepository(Term).insert([term(DEMO.hk1, '2025-08-18', '2025-12-28')]);
  await loadCsv(ds, 'tst-01_sinh_vien.csv', testStudentsCsv(), 'STUDENT', null);
  await loadDataset(ds, DEMO.hk1, Object.values(SECTIONS).flatMap(filesOf));
}

/** Nạp 1 file thử (2 bước), khẳng định 0 dòng lỗi. */
export async function loadCsv(
  ds: DataSource,
  fileName: string,
  csv: string,
  dataType: string,
  termId: string | null,
) {
  const staged = await uploadAndValidate(ds, fileName, csv, dataType, termId);
  expect(staged.errorRows, fileName).toBe(0);
  return confirmAndLoad(ds, staged.id);
}

/** Chạy đánh giá 1 học kỳ tại asOf (mặc định thủ công); email đưa vào `sent` thay vì hàng đợi. */
export async function evaluate(
  termId: string,
  asOf: Date,
  sent: string[] = [],
  trigger: EvaluationTrigger = EvaluationTrigger.MANUAL,
): Promise<string> {
  const runId = await requestEvaluation(
    {
      termId,
      courseId: null,
      trigger,
      asOf,
      actorId: IMPORT_ACTOR,
      importBatchId: null,
    },
    noEnqueue,
  );
  if (!runId) throw new Error('không tạo được lần chạy');
  await processEvaluationRun(runId, (ids) => {
    sent.push(...ids);
    return Promise.resolve();
  });
  return runId;
}
