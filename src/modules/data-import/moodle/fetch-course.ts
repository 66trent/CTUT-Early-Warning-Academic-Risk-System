/**
 * Đọc 1 khóa học Moodle qua web service CHỈ ĐỌC của plugin `local_ewars` (Phase 18): ảnh chụp cấu
 * trúc + điểm danh + điểm (1 lần gọi) và nhật ký (theo trang). Không đụng DB EWARS — kết quả đưa vào
 * hàm thuần `dataset.ts`. Lịch 10 phút chỉ gọi ảnh chụp để tính dấu vân tay.
 */
import { createHash } from 'node:crypto';
import { type z } from 'zod';
import { type MoodleClient, type MoodleParams } from './client';
import {
  courseLogsSchema,
  type CourseSnapshot,
  courseSnapshotSchema,
  type MoodleCourse,
  moodleCoursesSchema,
  type RawLogEvent,
} from './schemas';

const LOG_PAGE_SIZE = 5000;
/** Trần an toàn: 1 triệu sự kiện / khóa (1 lớp 80 em cả kỳ khoảng 30.000). */
const MAX_LOG_PAGES = 200;

async function get<S extends z.ZodType>(
  client: MoodleClient,
  fn: string,
  schema: S,
  params: MoodleParams = {},
): Promise<z.infer<S>> {
  const raw = await client.call<unknown>(fn, params);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Moodle trả dữ liệu không đúng cấu trúc (${fn}): ${parsed.error.issues[0]?.message ?? ''}`,
    );
  }
  return parsed.data;
}

/** Mọi khóa học trên Moodle (trừ trang chủ) — trang Kết nối Moodle chọn khóa để liên kết. */
export function listMoodleCourses(client: MoodleClient): Promise<MoodleCourse[]> {
  return get(client, 'local_ewars_get_courses', moodleCoursesSchema);
}

export function fetchCourseSnapshot(
  client: MoodleClient,
  moodleCourseId: number,
): Promise<CourseSnapshot> {
  return get(client, 'local_ewars_get_course_snapshot', courseSnapshotSchema, {
    courseid: moodleCourseId,
  });
}

/** Toàn bộ nhật ký của khóa, gọi TUẦN TỰ từng trang (gọi song song làm Moodle tranh khóa cache). */
export async function fetchCourseLogs(
  client: MoodleClient,
  moodleCourseId: number,
): Promise<RawLogEvent[]> {
  const events: RawLogEvent[] = [];
  for (let page = 0; page < MAX_LOG_PAGES; page += 1) {
    const result = await get(client, 'local_ewars_get_course_logs', courseLogsSchema, {
      courseid: moodleCourseId,
      afterid: events[events.length - 1]?.id ?? 0,
      limit: LOG_PAGE_SIZE,
    });
    for (const e of result.events) events.push(e);
    if (!result.more || result.events.length === 0) return events;
  }
  throw new Error(`Nhật ký khóa học quá dài (> ${MAX_LOG_PAGES * LOG_PAGE_SIZE} sự kiện).`);
}

/**
 * Dấu vân tay 1 khóa = mọi thứ trong ảnh chụp + danh sách sinh viên ghép được (Admin nhập thêm sinh
 * viên → đổi). KHÔNG gồm lượt xem trong nhật ký: click hằng ngày được kéo kèm lần đồng bộ khác hoặc
 * lần kéo đêm, không đáng tạo đợt nhập mỗi 10 phút.
 */
export function courseFingerprint(
  snapshot: CourseSnapshot,
  resolvedStudentIds: readonly string[],
): string {
  return createHash('sha256')
    .update(JSON.stringify([snapshot, [...resolvedStudentIds].sort()]))
    .digest('hex');
}
