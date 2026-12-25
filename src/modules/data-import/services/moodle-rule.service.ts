/**
 * Tự nhận lớp học phần từ Moodle (Phase 18b, người dùng chốt 2026-12-23 — docs/rules/12): Admin đặt quy
 * tắc 1 lần / học kỳ; khóa thuộc danh mục đã chọn, có mã 12 chữ số, bắt đầu trong học kỳ → tự nối, tự
 * đồng bộ. Lớp Admin đã tắt hoặc đặt Thủ công giữ nguyên.
 */
import { IsNull } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { MoodleCourseLink } from '@/db/entities/moodle-course-link.entity';
import { MoodleTermRule } from '@/db/entities/moodle-term-rule.entity';
import { Term } from '@/db/entities/term.entity';
import { User } from '@/db/entities/user.entity';
import { writeAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { type MoodleClient } from '../moodle/client';
import { listMoodleCourses } from '../moodle/fetch-course';
import { type MoodleCourse } from '../moodle/schemas';
import { getMoodleClientFromEnv } from './moodle-connection.service';
import {
  categoryPathOf,
  countsOf,
  courseStartDate,
  findOtherTermLinks,
  isStartOutsideTerm,
  newLink,
  requireOpenTerm,
  SECTION_CODE_PATTERN,
} from './moodle-link.service';
import { enqueueMoodleFlush, type MoodleFlushEnqueuer } from './moodle-queue';
import { ensureMoodleSystemUser } from './moodle-system-user';

export type RuleMatch = 'MATCH' | 'OTHER_CATEGORY' | 'NO_CODE' | 'NO_START_DATE' | 'OUTSIDE_TERM';

/** Khóa có đúng quy tắc không, chưa đúng thì vướng điều kiện nào (xét danh mục trước). */
export function matchCourse(
  course: { categoryIds: readonly number[]; idnumber: string; startDate: string | null },
  categoryIds: readonly number[] | null,
  term: Pick<Term, 'startDate' | 'endDate'>,
): RuleMatch {
  if (categoryIds && !course.categoryIds.some((id) => categoryIds.includes(id)))
    return 'OTHER_CATEGORY';
  if (!SECTION_CODE_PATTERN.test(course.idnumber.trim())) return 'NO_CODE';
  if (!course.startDate) return 'NO_START_DATE';
  return isStartOutsideTerm(course.startDate, term) ? 'OUTSIDE_TERM' : 'MATCH';
}

export interface MoodleRuleDto {
  autoLink: boolean;
  categoryIds: number[] | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export async function getMoodleRule(termId: string): Promise<MoodleRuleDto> {
  const ds = await getDataSource();
  const rule = await ds.getRepository(MoodleTermRule).findOneBy({ termId });
  if (!rule) return { autoLink: false, categoryIds: null, updatedAt: null, updatedBy: null };
  const user = await ds.getRepository(User).findOneBy({ userId: rule.updatedBy });
  return {
    autoLink: rule.autoLink,
    categoryIds: rule.categoryIds,
    updatedAt: rule.updatedAt.toISOString(),
    updatedBy: user?.fullName ?? rule.updatedBy,
  };
}

/** Khóa đủ điều kiện mà chưa có liên kết ở học kỳ này, chưa nối học kỳ khác, mã lớp chưa dùng. */
async function unlinkedMatches(
  courses: readonly MoodleCourse[],
  rule: MoodleTermRule,
  term: Term,
): Promise<MoodleCourse[]> {
  const links = await (
    await getDataSource()
  )
    .getRepository(MoodleCourseLink)
    .find({ select: { moodleCourseId: true, sectionCode: true }, where: { termId: term.termId } });
  const linked = new Set(links.map((l) => l.moodleCourseId));
  const codes = new Set(links.map((l) => l.sectionCode));
  const others = await findOtherTermLinks(
    courses.map((c) => c.id),
    term.termId,
  );
  return courses.filter((c) => {
    const code = c.idnumber.trim();
    if (linked.has(c.id) || others.has(c.id) || codes.has(code)) return false;
    const info = {
      categoryIds: c.categories.map((x) => x.id),
      idnumber: code,
      startDate: courseStartDate(c),
    };
    if (matchCourse(info, rule.categoryIds, term) !== 'MATCH') return false;
    codes.add(code);
    return true;
  });
}

async function linkCourses(term: Term, courses: readonly MoodleCourse[]): Promise<string[]> {
  if (courses.length === 0) return [];
  const actorId = await ensureMoodleSystemUser();
  const now = new Date();
  const links: MoodleCourseLink[] = [];
  for (const course of courses) {
    const link = await newLink(course, term.termId, actorId);
    Object.assign(link, { enabled: true, autoLinked: true, syncMode: 'AUTO', pendingEventAt: now });
    links.push(link);
  }
  const sectionCodes = links.map((l) => l.sectionCode);
  await (
    await getDataSource()
  ).transaction(async (em) => {
    await em.save(links);
    await writeAuditLog(
      {
        actorId,
        action: 'MOODLE_COURSES_AUTO_LINKED',
        targetType: 'Term',
        targetId: term.termId,
        detail: { termId: term.termId, count: links.length, sections: sectionCodes.slice(0, 200) },
      },
      em,
    );
  });
  logger.info({ termId: term.termId, count: links.length }, 'tự nhận lớp học phần từ Moodle');
  return sectionCodes;
}

/** Cập nhật danh mục + số đếm trên Moodle của các lớp đã nối (đối chiếu khi Moodle không trả lời). */
async function refreshLinks(courses: readonly MoodleCourse[]): Promise<void> {
  const repo = (await getDataSource()).getRepository(MoodleCourseLink);
  const byId = new Map(courses.map((c) => [c.id, c]));
  const links = await repo.find({ where: { term: { closedAt: IsNull() } } });
  const now = new Date();
  for (const link of links) {
    const course = byId.get(link.moodleCourseId);
    if (!course) continue;
    await repo.update(
      { id: link.id },
      {
        moodleCategory: categoryPathOf(course),
        moodleCounts: countsOf(course, now),
        moodleShortname: course.shortname.slice(0, 255),
        moodleFullname: course.fullname.slice(0, 255),
      },
    );
  }
}

/**
 * Đọc danh sách khóa 1 lần → cập nhật số đếm + tự nhận lớp mới của mọi học kỳ đang bật quy tắc. Trả mã
 * lớp vừa nhận theo học kỳ.
 */
export async function discoverMoodleCourses(
  deps: { client?: MoodleClient; termId?: string } = {},
): Promise<Map<string, string[]>> {
  const ds = await getDataSource();
  const courses = await listMoodleCourses(deps.client ?? getMoodleClientFromEnv());
  await refreshLinks(courses);
  const rules = await ds.getRepository(MoodleTermRule).find({
    where: { autoLink: true, ...(deps.termId ? { termId: deps.termId } : {}) },
    relations: { term: true },
  });
  const added = new Map<string, string[]>();
  for (const rule of rules) {
    const { term } = rule;
    if (!term || term.closedAt || term.isReplay) continue;
    const sections = await linkCourses(term, await unlinkedMatches(courses, rule, term));
    if (sections.length > 0) added.set(term.termId, sections);
  }
  return added;
}

/** Lưu quy tắc (Audit Log `MOODLE_RULE_UPDATED`) rồi nhận lớp ngay nếu đang bật. */
export async function saveMoodleRule(
  input: { termId: string; autoLink: boolean; categoryIds: number[] | null },
  actorId: string,
  deps: { client?: MoodleClient; enqueueFlush?: MoodleFlushEnqueuer } = {},
): Promise<{ linked: number }> {
  await requireOpenTerm(input.termId);
  const ds = await getDataSource();
  await ds.transaction(async (em) => {
    const before = await em.findOneBy(MoodleTermRule, { termId: input.termId });
    await em.upsert(MoodleTermRule, { ...input, updatedBy: actorId, updatedAt: new Date() }, [
      'termId',
    ]);
    await writeAuditLog(
      {
        actorId,
        action: 'MOODLE_RULE_UPDATED',
        targetType: 'Term',
        targetId: input.termId,
        detail: {
          before: before ? { autoLink: before.autoLink, categoryIds: before.categoryIds } : null,
          after: { autoLink: input.autoLink, categoryIds: input.categoryIds },
        },
      },
      em,
    );
  });
  return input.autoLink ? findNewMoodleCourses(input.termId, deps) : { linked: 0 };
}

/** "Tìm lớp mới": nhận lớp ngay thay vì chờ lịch dò. */
export async function findNewMoodleCourses(
  termId: string,
  deps: { client?: MoodleClient; enqueueFlush?: MoodleFlushEnqueuer } = {},
): Promise<{ linked: number }> {
  const rule = await (
    await getDataSource()
  )
    .getRepository(MoodleTermRule)
    .findOneBy({ termId, autoLink: true });
  if (!rule) throw new AppError('RULE_DISABLED', 'Bật nhận lớp tự động cho học kỳ này trước.');
  const added = (await discoverMoodleCourses({ client: deps.client, termId })).get(termId) ?? [];
  if (added.length > 0) await (deps.enqueueFlush ?? enqueueMoodleFlush)(termId, new Date());
  return { linked: added.length };
}
