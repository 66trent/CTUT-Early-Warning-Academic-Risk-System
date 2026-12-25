/**
 * Máy chủ Moodle GIẢ cho test: trả phản hồi web service đã ghi từ Moodle 4.1 Docker
 * (`tests/fixtures/moodle/web-service.json`, `npm run moodle:fixtures`): 2 khóa học của HK2_2025, mỗi
 * khóa 14 sinh viên. `transform` đổi mã thật sang mã thử; `patch` = "giảng viên sửa trên Moodle".
 */
import { readFileSync } from 'node:fs';
import {
  type MoodleClient,
  MoodleError,
  type MoodleParams,
} from '@/modules/data-import/moodle/client';
import { type RawLogEvent } from '@/modules/data-import/moodle/schemas';

/** Ảnh chụp thô (chưa qua Zod): cờ là 0/1. */
export interface RawSnapshot {
  course: { id: number };
  students: { userid: number; idnumber: string; email: string; enrolled: number }[];
  modules: { type: string; instance: number; due: number }[];
  statuses: { id: number; acronym: string; description: string; deleted: number }[];
  marks: { sessionid: number; userid: number; statusid: number }[];
  sessions: { id: number; start: number }[];
  grades: { itemid: number; userid: number; grade: number }[];
}
interface RawCourse {
  id: number;
  shortname: string;
  fullname: string;
  idnumber: string;
  startdate: number;
  enddate: number;
}
interface Recorded {
  siteInfo: unknown;
  courses: {
    course: RawCourse;
    snapshot: RawSnapshot;
    logs: RawLogEvent[];
  }[];
}

export interface FixtureClientOptions {
  transform?: (json: string) => string;
  /** Cộng vào id khóa học, để không trùng khóa đã nối trong DB đang dùng. */
  courseIdOffset?: number;
  /** Sửa ảnh chụp trước khi trả (gọi mỗi lần, có thể đổi giữa test). */
  patch?: (snapshot: RawSnapshot) => RawSnapshot;
  /** Mô tả ký hiệu riêng của test: bảng ký hiệu chung của trường (nếu có) không khớp nên vẫn phải hỏi. */
  newSymbols?: boolean;
  /** Sửa danh sách khóa học (thêm khóa, đổi mã, đổi danh mục…). */
  patchCourses?: (courses: FixtureCourse[]) => FixtureCourse[];
  /** Ném lỗi thay cho phản hồi (VD Moodle không trả lời). */
  fail?: (fn: string, params: MoodleParams) => Error | null;
}

export interface FixtureCourse extends RawCourse {
  categories: { id: number; name: string }[];
  students: number;
  sessions: number;
  activities: number;
}
/** Danh mục chứa 2 khóa học: Khoa thử › Học kỳ thử. */
export const FIXTURE_CATEGORIES = [
  { id: 9001, name: 'Khoa thử' },
  { id: 9002, name: 'Học kỳ thử' },
];

export interface FixtureMoodleClient extends MoodleClient {
  calls: { fn: string; params: MoodleParams }[];
}

/** Trang nhật ký nhỏ hơn lúc chạy thật để test luôn đi qua việc đọc nhiều trang. */
const LOG_PAGE = 1000;

/** Mã nội bộ của khóa trong fixture — đổi mỗi lần dựng lại Moodle nên không ghi cứng trong test. */
export function fixtureCourseId(sectionCode: string): number {
  const { courses } = JSON.parse(
    readFileSync('tests/fixtures/moodle/web-service.json', 'utf8'),
  ) as Recorded;
  const found = courses.find((c) => c.course.idnumber === sectionCode);
  if (!found) throw new Error(`Fixture không có khóa ${sectionCode}`);
  return found.course.id;
}

export function createFixtureMoodleClient(options: FixtureClientOptions = {}): FixtureMoodleClient {
  const text = readFileSync('tests/fixtures/moodle/web-service.json', 'utf8');
  const recorded = JSON.parse((options.transform ?? ((s) => s))(text)) as Recorded;
  const offset = options.courseIdOffset ?? 0;
  for (const c of recorded.courses) {
    c.course.id += offset;
    c.snapshot.course.id += offset;
  }
  const snapshotOf = (c: Recorded['courses'][number]): RawSnapshot => {
    const snapshot = structuredClone(c.snapshot);
    if (options.newSymbols) {
      for (const s of snapshot.statuses) s.description = `${s.description} (TST)`;
    }
    return options.patch ? options.patch(snapshot) : snapshot;
  };
  const courseList = (): FixtureCourse[] => {
    const list = recorded.courses.map((c) => {
      const s = snapshotOf(c);
      return {
        ...c.course,
        categories: FIXTURE_CATEGORIES,
        students: s.students.length,
        sessions: s.sessions.length,
        activities: s.modules.filter((m) => m.type === 'assign' || m.type === 'quiz').length,
      };
    });
    return options.patchCourses ? options.patchCourses(list) : list;
  };
  const respond = (fn: string, params: MoodleParams): unknown => {
    const failure = options.fail?.(fn, params);
    if (failure) throw failure;
    if (fn === 'core_webservice_get_site_info') return recorded.siteInfo;
    if (fn === 'local_ewars_get_courses') return courseList();
    const found = recorded.courses.find((c) => c.course.id === params.courseid);
    if (!found) throw new MoodleError('fixture_missing', `Fixture không có ${fn}`);
    if (fn === 'local_ewars_get_course_snapshot') {
      return snapshotOf(found);
    }
    if (fn === 'local_ewars_get_course_logs') {
      const rest = found.logs.filter((e) => e.id > Number(params.afterid));
      return { events: rest.slice(0, LOG_PAGE), more: rest.length > LOG_PAGE };
    }
    throw new MoodleError('fixture_missing', `Fixture không có hàm ${fn}`);
  };
  const calls: FixtureMoodleClient['calls'] = [];
  return {
    calls,
    async call<T>(fn: string, params: MoodleParams = {}): Promise<T> {
      calls.push({ fn, params });
      await Promise.resolve();
      return structuredClone(respond(fn, params)) as T;
    },
  };
}
