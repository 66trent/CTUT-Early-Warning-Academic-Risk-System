/**
 * Zod cho phản hồi web service Moodle EWARS dùng (docs/tich-hop-moodle.md mục 2b). Chỉ khai báo trường
 * cần. Ngoài `core_webservice_get_site_info`, mọi hàm do plugin `local_ewars` cung cấp (Phase 18) —
 * phản hồi KHÔNG có họ tên, địa chỉ IP.
 */
import { z } from 'zod';

const id = z.number().int();
const text = z
  .string()
  .nullish()
  .transform((v) => v ?? '');
const flag = z.number().int().transform(Boolean);

export const siteInfoSchema = z.object({
  sitename: z.string(),
  username: z.string(),
  release: z.string(),
  siteurl: z.string().nullish(),
  functions: z.array(z.object({ name: z.string() })),
});

const optionalCount = z
  .number()
  .int()
  .nullish()
  .transform((v) => v ?? null);

/** `local_ewars_get_courses`. Danh mục + số đếm có từ plugin 0.3; bản cũ hơn → rỗng / null. */
export const moodleCoursesSchema = z.array(
  z.object({
    id,
    shortname: z.string(),
    fullname: z.string(),
    idnumber: text,
    startdate: z.number(),
    enddate: z.number(),
    /** Các cấp danh mục, từ gốc tới danh mục chứa khóa. */
    categories: z
      .array(z.object({ id, name: z.string() }))
      .nullish()
      .transform((v) => v ?? []),
    students: optionalCount,
    sessions: optionalCount,
    activities: optionalCount,
  }),
);

/** `local_ewars_get_course_snapshot`. */
export const courseSnapshotSchema = z.object({
  course: z.object({
    id,
    shortname: z.string(),
    fullname: z.string(),
    idnumber: text,
    startdate: z.number(),
    enddate: z.number(),
    release: text,
  }),
  students: z.array(
    z.object({ userid: id, idnumber: text, email: text, enrolled: z.number().int() }),
  ),
  groups: z.array(z.object({ id, name: z.string(), idnumber: text, members: z.array(id) })),
  groupings: z.array(z.object({ id, name: z.string(), groupids: z.array(id) })),
  sections: z.array(
    z.object({ id, number: z.number().int(), name: text, visible: flag, availability: text }),
  ),
  modules: z.array(
    z.object({
      cmid: id,
      type: z.string(),
      instance: id,
      name: z.string(),
      idnumber: text,
      added: z.number().int(),
      visible: flag,
      section: id,
      availability: text,
      due: z.number().int(),
      opens: z.number().int(),
      maxgrade: z.number(),
      overrides: z.array(z.object({ groupid: id, userid: id, due: z.number().int() })),
    }),
  ),
  gradeitems: z.array(
    z.object({
      id,
      itemtype: z.string(),
      itemmodule: text,
      iteminstance: z.number().int(),
      name: text,
      grademax: z.number(),
      sortorder: z.number().int(),
    }),
  ),
  grades: z.array(z.object({ itemid: id, userid: id, grade: z.number() })),
  sessions: z.array(
    z.object({
      id,
      groupid: id,
      start: z.number().int(),
      duration: z.number().int(),
      description: text,
      early: z.number().int(),
    }),
  ),
  statuses: z.array(z.object({ id, acronym: z.string(), description: text, deleted: flag })),
  marks: z.array(z.object({ sessionid: id, userid: id, statusid: id })),
  activity: z.object({
    submissions: z.number().int(),
    lastsubmission: z.number().int(),
    attempts: z.number().int(),
    lastattempt: z.number().int(),
  }),
});

/** `local_ewars_get_course_logs` — 1 trang nhật ký (id tăng dần). */
export const courseLogsSchema = z.object({
  events: z.array(
    z.object({
      id,
      t: z.number().int(),
      name: z.string(),
      userid: id,
      relateduserid: id,
      objectid: id,
      cmid: id,
      extra: text,
    }),
  ),
  more: z.boolean(),
});

export type MoodleCourse = z.infer<typeof moodleCoursesSchema>[number];
export type CourseSnapshot = z.infer<typeof courseSnapshotSchema>;
export type SnapshotStudent = CourseSnapshot['students'][number];
export type SnapshotModule = CourseSnapshot['modules'][number];
export type RawLogEvent = z.infer<typeof courseLogsSchema>['events'][number];
