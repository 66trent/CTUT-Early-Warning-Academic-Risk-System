/**
 * `npm run moodle:fixtures` — ghi phản hồi web service của 2 khóa học học kỳ HK2_2025 trên Moodle
 * đang chạy vào tests/fixtures/moodle/web-service.json, để test đồng bộ không cần Moodle. Chỉ giữ
 * `STUDENTS_PER_COURSE` sinh viên đầu mỗi khóa (kèm nhật ký của các em và của giảng viên).
 * Cần: khóa học đã dựng (`npm run moodle:hoc-ky -- --dung`), token (`npm run moodle:setup`).
 */
import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createMoodleClient } from '../src/modules/data-import/moodle/client';
import {
  fetchCourseLogs,
  fetchCourseSnapshot,
  listMoodleCourses,
} from '../src/modules/data-import/moodle/fetch-course';

const OUT_DIR = 'tests/fixtures/moodle';
/** Hệ điều hành (buổi quên mở điểm danh, buổi bỏ sót) + Trí tuệ nhân tạo (nhóm, gia hạn, vào muộn). */
const SECTIONS = ['010100089102', '010100089601'];
const STUDENTS_PER_COURSE = 14;

async function main(): Promise<void> {
  const { MOODLE_BASE_URL: baseUrl, MOODLE_WS_TOKEN: token } = process.env;
  if (!baseUrl || !token) {
    throw new Error('Thiếu MOODLE_BASE_URL / MOODLE_WS_TOKEN — chạy npm run moodle:setup trước.');
  }
  const client = createMoodleClient({ baseUrl, token });
  const siteInfo = await client.call<{ functions: unknown }>('core_webservice_get_site_info');
  const all = await listMoodleCourses(client);
  const courses = [];
  for (const section of SECTIONS) {
    const course = all.find((c) => c.idnumber === section);
    if (!course) throw new Error(`Moodle chưa có khóa học ${section}.`);
    const snapshot = await fetchCourseSnapshot(client, course.id);
    const logs = await fetchCourseLogs(client, course.id);
    const everyone = new Set(snapshot.students.map((s) => s.userid));
    const kept = new Set(
      [...snapshot.students]
        .sort((a, b) => a.idnumber.localeCompare(b.idnumber))
        .slice(0, STUDENTS_PER_COURSE)
        .map((s) => s.userid),
    );
    const visible = (id: number) => !everyone.has(id) || kept.has(id);
    const raw = await client.call<typeof snapshot>('local_ewars_get_course_snapshot', {
      courseid: course.id,
    });
    courses.push({
      course,
      snapshot: {
        ...raw,
        students: raw.students.filter((s) => kept.has(s.userid)),
        groups: raw.groups.map((g) => ({ ...g, members: g.members.filter((m) => kept.has(m)) })),
        modules: raw.modules.map((m) => ({
          ...m,
          overrides: m.overrides.filter((o) => o.userid === 0 || kept.has(o.userid)),
        })),
        grades: raw.grades.filter((g) => kept.has(g.userid)),
        marks: raw.marks.filter((m) => kept.has(m.userid)),
      },
      logs: logs.filter((e) => visible(e.userid) && visible(e.relateduserid)),
    });
  }
  mkdirSync(OUT_DIR, { recursive: true });
  const text = JSON.stringify({ siteInfo, courses });
  writeFileSync(`${OUT_DIR}/web-service.json`, `${text}\n`);
  process.stdout.write(`moodle:fixtures — ${courses.length} khóa học, ${text.length} ký tự\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
