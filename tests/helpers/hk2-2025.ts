/**
 * Học kỳ HK2_2025 (docs/du-lieu/HK2_2025) cho test tích hợp, đổi sang mã `TST…` để không đụng dữ
 * liệu trong DB: lớp KTPM2411 → TSTB2411 (cả MSSV, email), lớp học phần 010100089102 → TST100089102.
 */
import { readFileSync } from 'node:fs';
import { type DataSource } from 'typeorm';
import { AdministrativeClass } from '@/db/entities/administrative-class.entity';
import { MoodleCourseLink } from '@/db/entities/moodle-course-link.entity';
import { RuleTrigger } from '@/db/entities/rule-trigger.entity';
import { Term } from '@/db/entities/term.entity';
import { User } from '@/db/entities/user.entity';
import { UserAccountStatus, UserRole } from '@/db/enums';
import { type MoodleClient } from '@/modules/data-import/moodle/client';
import { fetchCourseSnapshot, listMoodleCourses } from '@/modules/data-import/moodle/fetch-course';
import { setMoodleLink } from '@/modules/data-import/services/moodle-link.service';
import { cleanupDemo, loadCsv, vn } from './demo-setup';
import { IMPORT_ACTOR } from './import-helpers';

export const HK2_DIR = 'docs/du-lieu/HK2_2025';
export const HK2_ADVISOR = 'TSTGVH2';
export const HK2_SECTIONS = [
  '010100089202',
  '010100089102',
  '010100090201',
  '010100089601',
  '010100229901',
] as const;

const CLASS_CODES: Readonly<Record<string, string>> = {
  CNTT: 'TSTA',
  KTPM: 'TSTB',
  HTTT: 'TSTC',
  KHMT: 'TSTD',
  KHDL: 'TSTE',
};

/** Đổi lớp + MSSV (hoa và thường trong email) sang mã thử. */
export const toTestStudents = (text: string): string =>
  text
    .replace(/\b(CNTT|KTPM|HTTT|KHMT|KHDL)2411/g, (_, c: string) => `${CLASS_CODES[c]}2411`)
    .replace(
      /(cntt|ktpm|httt|khmt|khdl)2411/g,
      (_, c: string) => `${CLASS_CODES[c.toUpperCase()].toLowerCase()}2411`,
    );
/** Đổi thêm mã lớp học phần (12 số) và mã học phần (10 số). */
export const toTestCodes = (text: string): string =>
  toTestStudents(text)
    .replace(/HK2_2025/g, 'TSTHK2_25')
    .replace(/\b010100(\d{4}(?:\d{2})?)\b/g, 'TST100$1');

/** Kết quả tính độc lập (tinh_ket_qua.py) ở hết 1 tuần: `MSSV|học phần|luật|mức`, đã đổi mã thử. */
export function expectedTriggers(
  week: number,
  only: { section?: string; students?: ReadonlySet<string> } = {},
): string[] {
  const all = JSON.parse(readFileSync(`${HK2_DIR}/ket-qua-mong-doi.json`, 'utf8')) as Record<
    string,
    Record<string, string>
  >;
  return Object.entries(all[String(week)] ?? {})
    .flatMap(([key, rules]) => {
      const [section = '', student = ''] = key.split('|').map(toTestCodes);
      if (only.section && section !== toTestCodes(only.section)) return [];
      if (only.students && !only.students.has(student)) return [];
      return rules
        .split(' ')
        .map((r) => `${student}|${section.slice(0, -2)}|${r.replace(':', '|')}`);
    })
    .sort();
}

/** Dấu hiệu đã ghi của 1 lần đánh giá, cùng dạng với `expectedTriggers`. */
export async function storedTriggers(ds: DataSource, evaluationRunId: string): Promise<string[]> {
  const rows = await ds.getRepository(RuleTrigger).findBy({ evaluationRunId });
  return rows.map((t) => `${t.studentId}|${t.scopeId}|${t.ruleCode}|${t.severity}`).sort();
}

export async function cleanupHk2(ds: DataSource): Promise<void> {
  await cleanupDemo(ds);
  await ds.query(`DELETE FROM users WHERE user_id = $1`, [HK2_ADVISOR]);
}

/** 1 cố vấn, 5 lớp, học kỳ thử (cùng ngày với HK2_2025) và sinh viên (mặc định đủ 326 em). */
export async function setupHk2(
  ds: DataSource,
  term: { termId: string; isReplay?: boolean },
  keep: (mssv: string) => boolean = () => true,
): Promise<string[]> {
  await cleanupHk2(ds);
  await ds.getRepository(User).insert({
    userId: HK2_ADVISOR,
    fullName: 'Cố vấn thử HK2',
    email: `${HK2_ADVISOR.toLowerCase()}@ctuet.edu.vn`,
    role: UserRole.ADVISOR,
    accountStatus: UserAccountStatus.ACTIVE,
    authUserId: null,
  });
  await ds.getRepository(AdministrativeClass).insert(
    Object.values(CLASS_CODES).map((c) => ({
      classId: `${c}2411`,
      className: `Lớp thử ${c}2411`,
      departmentId: 'K.CNTT',
      cohortYear: '2024',
      advisorId: HK2_ADVISOR,
    })),
  );
  await ds.getRepository(Term).insert({
    termId: term.termId,
    termName: `Học kỳ thử ${term.termId}`,
    academicYear: '2025-2026',
    startDate: vn('2026-01-05'),
    endDate: vn('2026-05-17', '23:59:59'),
    isCurrent: false,
    isReplay: term.isReplay ?? false,
  });
  const [header = '', ...lines] = toTestStudents(
    readFileSync(`${HK2_DIR}/sinh-vien.csv`, 'utf8'),
  ).split(/\r?\n/);
  const kept = lines.filter((l) => l !== '' && keep(l.split(',')[0] ?? ''));
  await loadCsv(ds, 'tst-sinh-vien-hk2.csv', [header, ...kept].join('\n'), 'STUDENT', null);
  return kept.map((l) => l.split(',')[0] ?? '');
}

/** MSSV (đã đổi mã thử) có trong các khóa học của máy chủ Moodle giả. */
export async function fixtureStudents(client: MoodleClient): Promise<Set<string>> {
  const ids = new Set<string>();
  for (const course of await listMoodleCourses(client)) {
    for (const s of (await fetchCourseSnapshot(client, course.id)).students) ids.add(s.idnumber);
  }
  return ids;
}

/** Admin bật từng khóa học (tên lấy từ Moodle), rồi đổi liên kết sang mã lớp học phần thử. */
export async function linkFixtureCourses(
  ds: DataSource,
  termId: string,
  client: MoodleClient,
  courses: readonly { moodleId: number; section: string; course: string }[],
): Promise<void> {
  for (const c of courses) {
    await setMoodleLink(
      { termId, moodleCourseId: c.moodleId, enabled: true },
      IMPORT_ACTOR,
      client,
    );
    await ds
      .getRepository(MoodleCourseLink)
      .update(
        { termId, moodleCourseId: c.moodleId },
        { sectionCode: c.section, courseId: c.course },
      );
  }
}
