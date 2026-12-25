import { z } from 'zod';
import { AttendanceMark } from '@/db/enums';

const termId = z.string().trim().min(1, 'Chọn học kỳ.').max(10);
const sectionCode = z.string().trim().min(1).max(30);

/** Sửa mã / tên học phần của 1 lớp. */
export const moodleLinkSchema = z.object({
  termId,
  moodleCourseId: z.number().int().positive(),
  enabled: z.boolean(),
  courseId: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z]{3,20}$/, 'Mã học phần 3–20 ký tự chữ/số.')
    .optional(),
  courseName: z.string().trim().min(1, 'Nhập tên học phần.').max(150).optional(),
});

export const moodleCourseStatesSchema = z.object({
  termId,
  moodleCourseIds: z.array(z.number().int().positive()).min(1, 'Chọn ít nhất 1 lớp.').max(1000),
  state: z.enum(['AUTO', 'MANUAL', 'OFF']),
});

export const moodleRuleSchema = z.object({
  termId,
  autoLink: z.boolean(),
  /** null = mọi danh mục. */
  categoryIds: z
    .array(z.number().int().positive())
    .min(1, 'Chọn ít nhất 1 danh mục.')
    .max(200)
    .nullable(),
});

export const moodleTermSchema = z.object({ termId });
export const moodleSyncRequestSchema = z.object({
  termId,
  /** Không truyền = mọi lớp đang đồng bộ. */
  linkIds: z.array(z.uuid()).min(1).max(1000).optional(),
});
/** `sectionCode` không truyền = mọi lớp của lần đồng bộ. */
export const moodleSyncRunSchema = z.object({
  runId: z.uuid(),
  sectionCode: sectionCode.optional(),
});
export const moodleActivitySchema = z.object({ runId: z.uuid(), sectionCode });

export const moodleSymbolsSchema = z.object({
  termId,
  entries: z
    .array(
      z.object({
        acronym: z.string().min(1).max(10),
        description: z.string().max(100).nullable(),
        mark: z.enum(AttendanceMark, 'Chọn nghĩa cho từng ký hiệu.'),
      }),
    )
    .min(1)
    .max(50),
});
