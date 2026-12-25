/**
 * Liên kết khóa học Moodle ↔ lớp học phần của học kỳ (docs/rules/12): danh sách khóa kèm số đếm 2 bên,
 * điều kiện nối, sửa mã / tên học phần. Đổi trạng thái đồng bộ: `moodle-course-state.service`; tự nhận
 * lớp theo quy tắc: `moodle-rule.service`.
 */
import { getDataSource } from '@/db/data-source';
import { type MoodleCourseCounts, MoodleCourseLink } from '@/db/entities/moodle-course-link.entity';
import { Term } from '@/db/entities/term.entity';
import { type MoodleSyncMode } from '@/db/enums';
import { writeAuditLog } from '@/lib/audit';
import { toVnIsoDate } from '@/lib/dates';
import { AppError } from '@/lib/errors';
import { type MoodleClient } from '../moodle/client';
import { listMoodleCourses } from '../moodle/fetch-course';
import { type MoodleCourse } from '../moodle/schemas';
import { deriveCourseCode } from '../types/section-row';
import { getMoodleClientFromEnv } from './moodle-connection.service';

export const SECTION_CODE_PATTERN = /^\d{12}$/;

/** Số đếm trên Moodle; null khi tiện ích trên Moodle là bản cũ chưa trả số đếm. */
export function countsOf(course: MoodleCourse, at = new Date()): MoodleCourseCounts | null {
  const { students, sessions, activities } = course;
  if (students === null || sessions === null || activities === null) return null;
  return { students, sessions, activities, at: at.toISOString() };
}

export const categoryPathOf = (course: Pick<MoodleCourse, 'categories'>): string | null =>
  course.categories
    .map((c) => c.name)
    .join(' / ')
    .slice(0, 255) || null;

export interface MoodleCourseRowDto {
  moodleCourseId: number;
  shortname: string;
  fullname: string;
  idnumber: string;
  /** Course ID number đúng 12 chữ số → liên kết được. */
  linkable: boolean;
  /** Khóa đã nối nhưng không còn trên Moodle (hoặc Moodle đang không trả lời → `false`, giữ số cũ). */
  missing: boolean;
  /** Ngày bắt đầu khóa trên Moodle (`YYYY-MM-DD` giờ Việt Nam), null khi Moodle không đặt. */
  startDate: string | null;
  /** Ngày bắt đầu khóa nằm ngoài học kỳ đang chọn → cảnh báo (có thể nhầm học kỳ). */
  startOutsideTerm: boolean;
  /** Khóa đã nối với học kỳ KHÁC (đang bật hoặc đã đồng bộ) → không bật được ở học kỳ này. */
  otherTerm: { termId: string; termName: string } | null;
  category: string | null;
  /** Id danh mục từ gốc tới danh mục chứa khóa. */
  categoryIds: number[];
  counts: MoodleCourseCounts | null;
  link: {
    id: string;
    enabled: boolean;
    autoLinked: boolean;
    sectionCode: string;
    courseId: string;
    courseName: string;
    lastSyncAt: string | null;
    lastError: string | null;
    syncMode: MoodleSyncMode;
    lastCheckedAt: string | null;
    /** Lớp Thủ công: Moodle có dữ liệu mới chưa nhập. */
    moodleChangedAt: string | null;
    unknownStudents: number;
    leftStudents: number;
    removedActivities: number;
  } | null;
}

function toLinkDto(link: MoodleCourseLink): NonNullable<MoodleCourseRowDto['link']> {
  return {
    id: link.id,
    enabled: link.enabled,
    autoLinked: link.autoLinked,
    sectionCode: link.sectionCode,
    courseId: link.courseId,
    courseName: link.courseName,
    lastSyncAt: link.lastSyncAt?.toISOString() ?? null,
    lastError: link.lastError,
    syncMode: link.syncMode,
    lastCheckedAt: link.lastCheckedAt?.toISOString() ?? null,
    moodleChangedAt: link.moodleChangedAt?.toISOString() ?? null,
    unknownStudents: link.unknownStudents.length,
    leftStudents: link.leftStudents.length,
    removedActivities: link.removedActivities.length,
  };
}

/**
 * Học kỳ KHÁC mà từng khóa Moodle đang nối (liên kết đang bật hoặc đã đồng bộ ít nhất 1 lần). Một khóa
 * Moodle = 1 lớp học phần của 1 học kỳ (lỗi 18/12: nối khóa HK1 vào HK2 làm dữ liệu HK1 lọt sang HK2).
 * Liên kết đã tắt và chưa đồng bộ lần nào không tính (chưa đưa dữ liệu vào đâu).
 */
export async function findOtherTermLinks(
  moodleCourseIds: readonly number[],
  termId: string,
): Promise<Map<number, { termId: string; termName: string }>> {
  if (moodleCourseIds.length === 0) return new Map();
  const rows = await (
    await getDataSource()
  )
    .getRepository(MoodleCourseLink)
    .createQueryBuilder('l')
    .innerJoin(Term, 't', 't.termId = l.termId')
    .select('l.moodleCourseId', 'moodleCourseId')
    .addSelect('t.termId', 'termId')
    .addSelect('t.termName', 'termName')
    .where('l.moodleCourseId IN (:...ids)', { ids: moodleCourseIds })
    .andWhere('l.termId <> :termId', { termId })
    .andWhere('(l.enabled = true OR l.lastSyncAt IS NOT NULL)')
    .orderBy('t.startDate', 'DESC')
    .getRawMany<{ moodleCourseId: number; termId: string; termName: string }>();
  const result = new Map<number, { termId: string; termName: string }>();
  for (const r of rows) {
    const id = Number(r.moodleCourseId);
    if (!result.has(id)) result.set(id, { termId: r.termId, termName: r.termName });
  }
  return result;
}

/** Ngày bắt đầu khóa Moodle (giây Unix, 0 = không đặt) theo ngày Việt Nam. */
export function courseStartDate(course: Pick<MoodleCourse, 'startdate'>): string | null {
  return course.startdate > 0 ? toVnIsoDate(new Date(course.startdate * 1000)) : null;
}

/** Ngày bắt đầu khóa nằm ngoài [ngày bắt đầu, ngày kết thúc] của học kỳ (so theo ngày Việt Nam). */
export function isStartOutsideTerm(
  startDate: string | null,
  term: Pick<Term, 'startDate' | 'endDate'>,
): boolean {
  if (!startDate) return false;
  return startDate < toVnIsoDate(term.startDate) || startDate > toVnIsoDate(term.endDate);
}

function rowOfLink(link: MoodleCourseLink, missing: boolean): MoodleCourseRowDto {
  return {
    moodleCourseId: link.moodleCourseId,
    shortname: link.moodleShortname,
    fullname: link.moodleFullname,
    idnumber: link.sectionCode,
    linkable: !missing,
    missing,
    startDate: null,
    startOutsideTerm: false,
    otherTerm: null,
    category: link.moodleCategory,
    categoryIds: [],
    counts: link.moodleCounts,
    link: toLinkDto(link),
  };
}

/**
 * Danh sách khóa học Moodle + liên kết với học kỳ đang chọn. Khóa đã liên kết mà không còn trên Moodle
 * vẫn hiện (để Admin tắt). `client = null` (Moodle không trả lời): chỉ các lớp đã nối, số đếm lần cuối.
 */
export async function listMoodleCourseRows(
  termId: string,
  client: MoodleClient | null = getMoodleClientFromEnv(),
): Promise<MoodleCourseRowDto[]> {
  const dataSource = await getDataSource();
  const [courses, links, term] = await Promise.all([
    client ? listMoodleCourses(client) : Promise.resolve([]),
    dataSource.getRepository(MoodleCourseLink).find({ where: { termId } }),
    dataSource.getRepository(Term).findOneByOrFail({ termId }),
  ]);
  const others = await findOtherTermLinks(
    courses.map((c) => c.id),
    termId,
  );
  const byCourse = new Map(links.map((l) => [l.moodleCourseId, l]));
  const rows: MoodleCourseRowDto[] = courses.map((c) => {
    const link = byCourse.get(c.id);
    byCourse.delete(c.id);
    const startDate = courseStartDate(c);
    return {
      moodleCourseId: c.id,
      shortname: c.shortname,
      fullname: c.fullname,
      idnumber: c.idnumber.trim(),
      linkable: SECTION_CODE_PATTERN.test(c.idnumber.trim()),
      missing: false,
      startDate,
      startOutsideTerm: isStartOutsideTerm(startDate, term),
      otherTerm: others.get(c.id) ?? null,
      category: categoryPathOf(c),
      categoryIds: c.categories.map((x) => x.id),
      counts: countsOf(c),
      link: link ? toLinkDto(link) : null,
    };
  });
  for (const link of byCourse.values()) rows.push(rowOfLink(link, client !== null));
  // Khóa liên kết được lên trước, theo mã lớp học phần.
  return rows.sort(
    (a, b) => Number(b.linkable) - Number(a.linkable) || a.idnumber.localeCompare(b.idnumber),
  );
}

/** Tên học phần mặc định từ tên khóa Moodle: bỏ phần nhóm / học kỳ ("Mạng máy tính (nhóm 01) — HK1"). */
export function defaultCourseName(fullname: string): string {
  return (
    fullname
      .split(/\s+[(—–-]\s*/)[0]
      ?.trim()
      .slice(0, 150) || fullname.slice(0, 150)
  );
}

/** Học kỳ nhận khóa Moodle: chưa chốt, không phải học kỳ chạy lại. */
export async function requireOpenTerm(termId: string): Promise<Term> {
  const term = await (await getDataSource()).getRepository(Term).findOneBy({ termId });
  if (!term) throw new AppError('TERM_NOT_FOUND', 'Không tìm thấy học kỳ.');
  if (term.closedAt) throw new AppError('TERM_CLOSED', `${term.termName} đã chốt.`);
  if (term.isReplay) {
    throw new AppError(
      'TERM_REPLAY',
      `${term.termName} là học kỳ chạy lại — không nối khóa Moodle (dữ liệu chỉ vào qua lệnh chạy lại).`,
    );
  }
  return term;
}

/** Liên kết mới (chưa lưu) từ khóa Moodle; ném lỗi khi mã lớp học phần chưa đúng 12 chữ số. */
export async function newLink(
  course: MoodleCourse,
  termId: string,
  actorId: string,
): Promise<MoodleCourseLink> {
  const sectionCode = course.idnumber.trim();
  if (!SECTION_CODE_PATTERN.test(sectionCode)) {
    throw new AppError(
      'INVALID_SECTION_CODE',
      `Khóa "${course.fullname}" chưa có mã khóa học 12 chữ số (mã lớp học phần) trên Moodle.`,
    );
  }
  return (await getDataSource()).getRepository(MoodleCourseLink).create({
    moodleCourseId: course.id,
    termId,
    sectionCode,
    courseId: deriveCourseCode(sectionCode),
    courseName: defaultCourseName(course.fullname),
    moodleShortname: course.shortname.slice(0, 255),
    moodleFullname: course.fullname.slice(0, 255),
    moodleCategory: categoryPathOf(course),
    moodleCounts: countsOf(course),
    enabled: false,
    autoLinked: false,
    syncMode: 'MANUAL',
    unknownStudents: [],
    updatedBy: actorId,
  });
}

export const otherTermError = (termName: string) =>
  new AppError(
    'MOODLE_COURSE_IN_OTHER_TERM',
    `Khóa này đã nối với ${termName}. Mỗi khóa Moodle là 1 lớp học phần của 1 học kỳ — học kỳ mới cần khóa Moodle mới.`,
  );

export interface SetMoodleLinkInput {
  termId: string;
  moodleCourseId: number;
  enabled: boolean;
  courseId?: string;
  courseName?: string;
}

async function findMoodleCourse(
  client: MoodleClient,
  moodleCourseId: number,
): Promise<MoodleCourse> {
  const course = (await listMoodleCourses(client)).find((c) => c.id === moodleCourseId);
  if (!course)
    throw new AppError('MOODLE_COURSE_NOT_FOUND', 'Không tìm thấy khóa học trên Moodle.');
  return course;
}

/** Bật/tắt + sửa mã, tên học phần của 1 lớp; lần đầu lấy mã + tên từ Moodle. Ghi Audit Log. */
export async function setMoodleLink(
  input: SetMoodleLinkInput,
  actorId: string,
  client?: MoodleClient,
): Promise<void> {
  const dataSource = await getDataSource();
  await requireOpenTerm(input.termId);
  if (input.enabled) {
    const other = (await findOtherTermLinks([input.moodleCourseId], input.termId)).get(
      input.moodleCourseId,
    );
    if (other) throw otherTermError(other.termName);
  }
  const link =
    (await dataSource
      .getRepository(MoodleCourseLink)
      .findOneBy({ termId: input.termId, moodleCourseId: input.moodleCourseId })) ??
    (await newLink(
      await findMoodleCourse(client ?? getMoodleClientFromEnv(), input.moodleCourseId),
      input.termId,
      actorId,
    ));
  const pick = (l: MoodleCourseLink) => ({
    enabled: l.enabled,
    courseId: l.courseId,
    courseName: l.courseName,
  });
  const before = pick(link);
  link.enabled = input.enabled;
  if (input.courseId !== undefined) link.courseId = input.courseId;
  if (input.courseName !== undefined) link.courseName = input.courseName;
  link.updatedBy = actorId;
  await dataSource.transaction(async (em) => {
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
          before,
          after: pick(saved),
        },
      },
      em,
    );
  });
}
