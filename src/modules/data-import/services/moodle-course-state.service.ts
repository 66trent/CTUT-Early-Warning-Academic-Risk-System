/**
 * Đổi trạng thái đồng bộ của 1 hoặc nhiều lớp (Phase 18b — docs/rules/12): Tự động (đọc xong tự nhập khi
 * lỗi ≤ 10% và ký hiệu đã rõ) · Thủ công (chờ Admin xác nhận) · Không đồng bộ. Lớp không đổi được thì bỏ
 * qua và nêu lý do, không chặn các lớp còn lại.
 */
import { In } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { MoodleCourseLink } from '@/db/entities/moodle-course-link.entity';
import { writeAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { type MoodleClient } from '../moodle/client';
import { listMoodleCourses } from '../moodle/fetch-course';
import { getMoodleClientFromEnv } from './moodle-connection.service';
import {
  findOtherTermLinks,
  newLink,
  otherTermError,
  requireOpenTerm,
} from './moodle-link.service';
import { enqueueMoodleFlush, type MoodleFlushEnqueuer } from './moodle-queue';
import { discardWaitingBatches } from './moodle-review.service';

export const MOODLE_COURSE_STATES = ['AUTO', 'MANUAL', 'OFF'] as const;
export type MoodleCourseState = (typeof MOODLE_COURSE_STATES)[number];

export interface SetCourseStatesInput {
  termId: string;
  moodleCourseIds: number[];
  state: MoodleCourseState;
}
export interface SetCourseStatesResult {
  changed: number;
  skipped: { label: string; reason: string }[];
}

const stateOf = (l: Pick<MoodleCourseLink, 'enabled' | 'syncMode'>): MoodleCourseState =>
  l.enabled ? l.syncMode : 'OFF';

/** Liên kết của các khóa được chọn; khóa chưa nối → tạo mới từ thông tin trên Moodle. */
async function linksFor(
  input: SetCourseStatesInput,
  actorId: string,
  client: MoodleClient | undefined,
  skipped: SetCourseStatesResult['skipped'],
): Promise<MoodleCourseLink[]> {
  const repo = (await getDataSource()).getRepository(MoodleCourseLink);
  const links = await repo.findBy({
    termId: input.termId,
    moodleCourseId: In(input.moodleCourseIds),
  });
  const known = new Set(links.map((l) => l.moodleCourseId));
  const missing = input.moodleCourseIds.filter((id) => !known.has(id));
  // Khóa chưa nối mà chọn "Không đồng bộ" → vốn đã không đồng bộ.
  if (missing.length === 0 || input.state === 'OFF') return links;
  const courses = new Map(
    (await listMoodleCourses(client ?? getMoodleClientFromEnv())).map((c) => [c.id, c]),
  );
  const codes = new Set(
    (await repo.find({ select: { sectionCode: true }, where: { termId: input.termId } })).map(
      (l) => l.sectionCode,
    ),
  );
  for (const id of missing) {
    const course = courses.get(id);
    if (!course) {
      skipped.push({ label: `Khóa ${id}`, reason: 'Không tìm thấy trên Moodle.' });
      continue;
    }
    if (codes.has(course.idnumber.trim())) {
      skipped.push({
        label: course.shortname,
        reason: `Mã ${course.idnumber.trim()} đã dùng cho 1 khóa Moodle khác của học kỳ này.`,
      });
      continue;
    }
    codes.add(course.idnumber.trim());
    try {
      links.push(await newLink(course, input.termId, actorId));
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      skipped.push({ label: course.shortname, reason: error.message });
    }
  }
  return links;
}

async function saveState(link: MoodleCourseLink, state: MoodleCourseState, actorId: string) {
  const before = stateOf(link);
  link.enabled = state !== 'OFF';
  if (state !== 'OFF') link.syncMode = state;
  link.updatedBy = actorId;
  link.pendingEventAt = state === 'AUTO' ? new Date() : null;
  await (
    await getDataSource()
  ).transaction(async (em) => {
    const saved = await em.save(link);
    await writeAuditLog(
      {
        actorId,
        action: 'MOODLE_LINK_UPDATED',
        targetType: 'MoodleCourseLink',
        targetId: saved.id,
        detail: {
          termId: saved.termId,
          sectionCode: saved.sectionCode,
          before: { state: before },
          after: { state },
        },
      },
      em,
    );
  });
}

export async function setMoodleCourseStates(
  input: SetCourseStatesInput,
  actorId: string,
  deps: { client?: MoodleClient; enqueueFlush?: MoodleFlushEnqueuer } = {},
): Promise<SetCourseStatesResult> {
  await requireOpenTerm(input.termId);
  const skipped: SetCourseStatesResult['skipped'] = [];
  const links = await linksFor(input, actorId, deps.client, skipped);
  const others =
    input.state === 'OFF'
      ? new Map()
      : await findOtherTermLinks(input.moodleCourseIds, input.termId);
  const toAuto: string[] = [];
  let changed = 0;
  for (const link of links) {
    const other = others.get(link.moodleCourseId) as { termName: string } | undefined;
    if (other) {
      skipped.push({ label: link.sectionCode, reason: otherTermError(other.termName).message });
      continue;
    }
    if (stateOf(link) === input.state) continue;
    await saveState(link, input.state, actorId);
    changed += 1;
    if (input.state === 'AUTO') toAuto.push(link.sectionCode);
  }
  if (toAuto.length > 0) {
    // Bản chờ Admin xác nhận trước đây được thay bằng bản đọc mới nhất ngay sau đây.
    await discardWaitingBatches(input.termId, toAuto, actorId, { mode: 'MANUAL' });
    await (deps.enqueueFlush ?? enqueueMoodleFlush)(input.termId, new Date());
  }
  return { changed, skipped };
}
