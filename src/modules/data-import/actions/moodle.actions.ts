'use server';

import { type ZodType } from 'zod';
import { UserRole } from '@/db/enums';
import { runAction } from '@/lib/action';
import { type SessionUser } from '@/lib/authz';
import { type ActionResult } from '@/lib/errors';
import {
  getMoodleActivity,
  type MoodleActivityDetailDto,
} from '../services/moodle-activity.service';
import { confirmMoodleSymbols } from '../services/moodle-auto.service';
import {
  setMoodleCourseStates,
  type SetCourseStatesResult,
} from '../services/moodle-course-state.service';
import { getMoodlePulse } from '../services/moodle-flow.service';
import { setMoodleLink } from '../services/moodle-link.service';
import {
  confirmMoodleSync,
  type ConfirmMoodleResult,
  discardMoodleSync,
} from '../services/moodle-review.service';
import { findNewMoodleCourses, saveMoodleRule } from '../services/moodle-rule.service';
import { requestMoodleSync, type RequestSyncResult } from '../services/moodle-sync.service';
import {
  moodleActivitySchema,
  moodleCourseStatesSchema,
  moodleLinkSchema,
  moodleRuleSchema,
  moodleSymbolsSchema,
  moodleSyncRequestSchema,
  moodleSyncRunSchema,
  moodleTermSchema,
} from '../validators/moodle';

/** Trang Kết nối Moodle — chỉ Admin; thao tác đổi dữ liệu ghi Audit Log trong service. */
const ADMIN = [UserRole.ADMIN] as const;
const REVALIDATE = ['/admin/moodle', '/admin/imports'];

function adminAction<I, O>(
  raw: unknown,
  schema: ZodType<I>,
  run: (input: I, user: SessionUser) => Promise<O>,
  revalidate: string[] = REVALIDATE,
): Promise<ActionResult<O>> {
  return runAction(raw, { roles: ADMIN, schema, revalidate, run });
}

/** Sửa mã / tên học phần của 1 lớp. */
export async function setMoodleLinkAction(raw: unknown): Promise<ActionResult<null>> {
  return adminAction(raw, moodleLinkSchema, async (input, user) => {
    await setMoodleLink(input, user.userId);
    return null;
  });
}

/** Tự động / Thủ công / Không đồng bộ cho 1 hoặc nhiều lớp. */
export async function setMoodleCourseStatesAction(
  raw: unknown,
): Promise<ActionResult<SetCourseStatesResult>> {
  return adminAction(raw, moodleCourseStatesSchema, (input, user) =>
    setMoodleCourseStates(input, user.userId),
  );
}

export async function saveMoodleRuleAction(
  raw: unknown,
): Promise<ActionResult<{ linked: number }>> {
  return adminAction(raw, moodleRuleSchema, (input, user) => saveMoodleRule(input, user.userId));
}

export async function findNewMoodleCoursesAction(
  raw: unknown,
): Promise<ActionResult<{ linked: number }>> {
  return adminAction(raw, moodleTermSchema, (input) => findNewMoodleCourses(input.termId));
}

export async function requestMoodleSyncAction(
  raw: unknown,
): Promise<ActionResult<RequestSyncResult>> {
  return adminAction(raw, moodleSyncRequestSchema, (input, user) =>
    requestMoodleSync(input.termId, user.userId, undefined, input.linkIds),
  );
}

export async function confirmMoodleSyncAction(
  raw: unknown,
): Promise<ActionResult<ConfirmMoodleResult>> {
  return adminAction(raw, moodleSyncRunSchema, (input, user) =>
    confirmMoodleSync(input.runId, user.userId, undefined, input.sectionCode),
  );
}

export async function discardMoodleSyncAction(
  raw: unknown,
): Promise<ActionResult<{ discarded: number }>> {
  return adminAction(raw, moodleSyncRunSchema, (input, user) =>
    discardMoodleSync(input.runId, user.userId, input.sectionCode),
  );
}

/** Xác nhận nghĩa của ký hiệu điểm danh lạ, 1 lần cho mọi lớp đang chờ. */
export async function confirmMoodleSymbolsAction(
  raw: unknown,
): Promise<ActionResult<{ confirmed: number; released: number }>> {
  return adminAction(raw, moodleSymbolsSchema, (input, user) =>
    confirmMoodleSymbols(input.termId, input.entries, user.userId),
  );
}

/** "Có gì mới không" — trang hỏi mỗi 5 giây, chỉ tải lại khi dấu này đổi. Chỉ đọc. */
export async function getMoodlePulseAction(raw: unknown): Promise<ActionResult<string>> {
  return adminAction(raw, moodleTermSchema, (input) => getMoodlePulse(input.termId), []);
}

/** Chi tiết 1 dòng "Vừa diễn ra": sinh viên nào đổi dữ liệu gì, dấu hiệu nào đổi mức. Chỉ đọc. */
export async function getMoodleActivityAction(
  raw: unknown,
): Promise<ActionResult<MoodleActivityDetailDto>> {
  return adminAction(
    raw,
    moodleActivitySchema,
    (input) => getMoodleActivity(input.runId, input.sectionCode),
    [],
  );
}
