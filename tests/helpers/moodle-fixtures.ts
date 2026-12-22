/**
 * Máy chủ Moodle GIẢ cho test: trả phản hồi web service đã ghi từ Moodle 5.3 Docker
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
interface Recorded {
  siteInfo: unknown;
  courses: {
    course: { id: number; idnumber: string };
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
}

export interface FixtureMoodleClient extends MoodleClient {
  calls: { fn: string; params: MoodleParams }[];
}

/** Trang nhật ký nhỏ hơn lúc chạy thật để test luôn đi qua việc đọc nhiều trang. */
const LOG_PAGE = 1000;

export function createFixtureMoodleClient(options: FixtureClientOptions = {}): FixtureMoodleClient {
  const text = readFileSync('tests/fixtures/moodle/web-service.json', 'utf8');
  const recorded = JSON.parse((options.transform ?? ((s) => s))(text)) as Recorded;
  const offset = options.courseIdOffset ?? 0;
  for (const c of recorded.courses) {
    c.course.id += offset;
    c.snapshot.course.id += offset;
  }
  const respond = (fn: string, params: MoodleParams): unknown => {
    if (fn === 'core_webservice_get_site_info') return recorded.siteInfo;
    if (fn === 'local_ewars_get_courses') return recorded.courses.map((c) => c.course);
    const found = recorded.courses.find((c) => c.course.id === params.courseid);
    if (!found) throw new MoodleError('fixture_missing', `Fixture không có ${fn}`);
    if (fn === 'local_ewars_get_course_snapshot') {
      const snapshot = structuredClone(found.snapshot);
      return options.patch ? options.patch(snapshot) : snapshot;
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
