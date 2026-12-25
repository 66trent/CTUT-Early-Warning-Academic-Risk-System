/**
 * Bảng lớp học phần + danh sách "Cần xử lý" của trang Kết nối Moodle (Phase 18b — docs/rules/07, 12): đối
 * chiếu số đếm 2 bên, gom việc theo nguyên nhân để Admin chỉ xử lý ngoại lệ. Chỉ đọc.
 */
import { getDataSource } from '@/db/data-source';
import { MoodleCourseLink } from '@/db/entities/moodle-course-link.entity';
import { Term } from '@/db/entities/term.entity';
import { type MoodleClient } from '../moodle/client';
import { compareCounts, type CompareCounts, type CompareVerdict } from '../moodle-presentation';
import { listPendingSymbols, type PendingSymbolDto } from './moodle-auto.service';
import { listMoodleCourseRows, type MoodleCourseRowDto } from './moodle-link.service';
import {
  listReviewBatches,
  OPEN_RUN_STATUSES,
  type ReviewBatch,
  type ReviewReason,
} from './moodle-review.service';
import { getMoodleRule, matchCourse, type MoodleRuleDto } from './moodle-rule.service';

export type SectionState =
  'OFF' | 'READING' | 'REVIEW' | 'ERROR' | 'WAITING' | 'NEW_DATA' | 'NEVER' | 'OK';

export interface MoodleSectionDto {
  moodleCourseId: number;
  linkId: string | null;
  sectionCode: string;
  courseId: string | null;
  courseName: string;
  shortname: string;
  category: string | null;
  mode: 'AUTO' | 'MANUAL' | 'OFF';
  autoLinked: boolean;
  state: SectionState;
  /** Vì sao chưa bật được (khóa nối học kỳ khác, không còn trên Moodle…). */
  blocked: string | null;
  lastSyncAt: string | null;
  lastCheckedAt: string | null;
  lastError: string | null;
  moodle: CompareCounts | null;
  ewars: CompareCounts | null;
  /** null = chưa đủ dữ liệu để so (chưa đồng bộ, Moodle chưa trả số đếm). */
  verdict: CompareVerdict | null;
  unknownStudents: number;
  leftStudents: number;
  removedActivities: number;
}

/** Số đếm trong hệ thống theo lớp (gồm cả em đã đánh dấu rút học phần — Moodle vẫn còn tên em). */
async function ewarsCounts(termId: string): Promise<Map<string, CompareCounts>> {
  const rows = await (
    await getDataSource()
  ).query<({ section: string } & CompareCounts)[]>(
    `SELECT l.section_code AS section,
       (SELECT count(*)::int FROM enrollments e WHERE e.term_id = $1 AND e.section_code = l.section_code) AS students,
       (SELECT count(*)::int FROM class_sessions s WHERE s.term_id = $1 AND s.section_code = l.section_code) AS sessions,
       (SELECT count(*)::int FROM lms_activities a WHERE a.term_id = $1 AND a.section_code = l.section_code) AS activities
     FROM moodle_course_links l WHERE l.term_id = $1`,
    [termId],
  );
  return new Map(rows.map(({ section, ...counts }) => [section, counts]));
}

/** Lớp đang nằm trong 1 lần đồng bộ chưa xong và chưa đọc tới. */
async function readingLinks(termId: string): Promise<Set<string>> {
  const rows = await (
    await getDataSource()
  ).query<{ id: string }[]>(
    `SELECT l.id FROM moodle_sync_runs r
     JOIN moodle_course_links l ON l.term_id = r.term_id AND l.enabled AND l.sync_mode = r.mode
       AND (r.link_ids IS NULL OR r.link_ids ? l.id::text)
     WHERE r.term_id = $1 AND r.status = ANY($2::text[])
       AND NOT COALESCE(r.stats->'courses' @> jsonb_build_array(jsonb_build_object('linkId', l.id::text)), false)`,
    [termId, OPEN_RUN_STATUSES],
  );
  return new Set(rows.map((r) => r.id));
}

function stateOf(
  row: MoodleCourseRowDto,
  review: ReviewBatch | undefined,
  reading: ReadonlySet<string>,
): SectionState {
  const { link } = row;
  if (!link?.enabled) return 'OFF';
  if (reading.has(link.id)) return 'READING';
  if (review) return review.reason === 'CONFIRM' ? 'WAITING' : 'REVIEW';
  if (link.lastError || row.missing) return 'ERROR';
  if (link.moodleChangedAt) return 'NEW_DATA';
  return link.lastSyncAt ? 'OK' : 'NEVER';
}

function toSection(
  row: MoodleCourseRowDto,
  ctx: {
    counts: ReadonlyMap<string, CompareCounts>;
    reviews: ReadonlyMap<string, ReviewBatch>;
    reading: ReadonlySet<string>;
  },
): MoodleSectionDto {
  const { link } = row;
  const ewars =
    link?.enabled && link.lastSyncAt ? (ctx.counts.get(link.sectionCode) ?? null) : null;
  // Em chưa có hồ sơ đã được bỏ qua khi nhập, em rời khóa vẫn còn trong hệ thống: đều nêu ở cột riêng,
  // không tính là lệch.
  const expected =
    row.counts && link
      ? {
          students: row.counts.students - link.unknownStudents + link.leftStudents,
          sessions: row.counts.sessions,
          activities: row.counts.activities + link.removedActivities,
        }
      : null;
  return {
    moodleCourseId: row.moodleCourseId,
    linkId: link?.id ?? null,
    sectionCode: link?.sectionCode ?? row.idnumber,
    courseId: link?.courseId ?? null,
    courseName: link?.courseName ?? row.fullname,
    shortname: row.shortname,
    category: row.category,
    mode: link?.enabled ? link.syncMode : 'OFF',
    autoLinked: link?.autoLinked ?? false,
    state: stateOf(row, link ? ctx.reviews.get(link.sectionCode) : undefined, ctx.reading),
    blocked: row.otherTerm && !link?.enabled ? `Đã nối với ${row.otherTerm.termName}` : null,
    lastSyncAt: link?.lastSyncAt ?? null,
    lastCheckedAt: link?.lastCheckedAt ?? null,
    lastError: row.missing ? 'Không còn khóa học này trên Moodle.' : (link?.lastError ?? null),
    moodle: row.counts
      ? {
          students: row.counts.students,
          sessions: row.counts.sessions,
          activities: row.counts.activities,
        }
      : null,
    ewars,
    verdict: expected && ewars ? compareCounts(expected, ewars) : null,
    unknownStudents: link?.unknownStudents ?? 0,
    leftStudents: link?.leftStudents ?? 0,
    removedActivities: link?.removedActivities ?? 0,
  };
}

// ── Cần xử lý ───────────────────────────────────────────────────────────────────────────

export interface TodoSection {
  sectionCode: string;
  courseName: string;
  linkId: string | null;
}
export interface TodoBatch extends TodoSection {
  runId: string;
  batchId: string;
  errorRows: number;
  totalRows: number;
  message: string | null;
}
export interface MoodleTodoDto {
  symbols: PendingSymbolDto[];
  /** Hơn 10% dòng lỗi → Admin xem rồi nhập hoặc hủy. */
  highError: TodoBatch[];
  rejected: TodoBatch[];
  /** Lớp Thủ công có dữ liệu sẵn sàng nhập. */
  toConfirm: TodoBatch[];
  readErrors: (TodoSection & { error: string })[];
  /** Lớp Thủ công: Moodle có dữ liệu mới chưa đọc. */
  newData: TodoSection[];
  unknownStudents: { total: number; sections: (TodoSection & { count: number })[] };
  /** Khóa trong danh mục đã chọn nhưng chưa có mã lớp học phần 12 chữ số. */
  missingCode: { moodleCourseId: number; fullname: string; idnumber: string }[];
  departures: (TodoSection & { left: number; removed: number })[];
  /** Số việc (nhóm) — hiện cạnh tiêu đề. */
  count: number;
}

function buildTodo(
  sections: readonly MoodleSectionDto[],
  reviews: readonly ReviewBatch[],
  symbols: PendingSymbolDto[],
  missingCode: MoodleTodoDto['missingCode'],
): MoodleTodoDto {
  const active = sections.filter((s) => s.mode !== 'OFF');
  const bySection = new Map(active.map((s) => [s.sectionCode, s]));
  const pick = (s: MoodleSectionDto): TodoSection => ({
    sectionCode: s.sectionCode,
    courseName: s.courseName,
    linkId: s.linkId,
  });
  const batches = (reason: ReviewReason): TodoBatch[] =>
    reviews.flatMap((b) => {
      const s = bySection.get(b.sectionCode);
      if (b.reason !== reason || !s) return [];
      const { runId, batchId, errorRows, totalRows, errorMessage: message } = b;
      return [{ ...pick(s), runId, batchId, errorRows, totalRows, message }];
    });
  const unknown = active.filter((s) => s.unknownStudents > 0);
  const todo = {
    symbols,
    highError: batches('HIGH_ERROR'),
    rejected: batches('REJECTED'),
    toConfirm: batches('CONFIRM'),
    readErrors: active.flatMap((s) =>
      s.state === 'ERROR' && s.lastError ? [{ ...pick(s), error: s.lastError }] : [],
    ),
    newData: active.filter((s) => s.state === 'NEW_DATA').map(pick),
    unknownStudents: {
      total: unknown.reduce((n, s) => n + s.unknownStudents, 0),
      sections: unknown.map((s) => ({ ...pick(s), count: s.unknownStudents })),
    },
    missingCode,
    departures: active
      .filter((s) => s.leftStudents + s.removedActivities > 0)
      .map((s) => ({ ...pick(s), left: s.leftStudents, removed: s.removedActivities })),
  };
  const groups = [
    todo.symbols,
    todo.highError,
    todo.rejected,
    todo.toConfirm,
    todo.readErrors,
    todo.newData,
    todo.unknownStudents.sections,
    todo.missingCode,
    todo.departures,
  ];
  return { ...todo, count: groups.filter((g) => g.length > 0).length };
}

// ── Trang ───────────────────────────────────────────────────────────────────────────────

export interface CategoryOptionDto {
  id: number;
  name: string;
  /** Khóa có đủ mã 12 chữ số và bắt đầu trong học kỳ, kể cả ở danh mục con. */
  eligible: number;
}
export interface MoodleOverviewDto {
  sections: MoodleSectionDto[];
  todo: MoodleTodoDto;
  rule: MoodleRuleDto & { categoryNames: string[] };
  categories: CategoryOptionDto[];
}

function categoryOptions(rows: readonly MoodleCourseRowDto[], term: Term): CategoryOptionDto[] {
  const options = new Map<number, CategoryOptionDto>();
  for (const row of rows) {
    const names = row.category?.split(' / ') ?? [];
    const eligible = matchCourse(row, null, term) === 'MATCH' && !row.otherTerm ? 1 : 0;
    row.categoryIds.forEach((id, i) => {
      const option = options.get(id) ?? {
        id,
        name: names.slice(0, i + 1).join(' / ') || `Danh mục ${id}`,
        eligible: 0,
      };
      option.eligible += eligible;
      options.set(id, option);
    });
  }
  return [...options.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

/** `client = null`: Moodle không trả lời → vẫn hiện các lớp đã nối với số đếm lần gần nhất. */
export async function getMoodleOverview(
  termId: string,
  client: MoodleClient | null,
): Promise<MoodleOverviewDto> {
  const ds = await getDataSource();
  const [rows, counts, reviews, reading, symbols, rule, term] = await Promise.all([
    listMoodleCourseRows(termId, client),
    ewarsCounts(termId),
    listReviewBatches(termId),
    readingLinks(termId),
    listPendingSymbols(termId),
    getMoodleRule(termId),
    ds.getRepository(Term).findOneByOrFail({ termId }),
  ]);
  const ctx = { counts, reviews: new Map(reviews.map((b) => [b.sectionCode, b])), reading };
  // Khóa của học kỳ khác không hiện, trừ khóa đã nối; khóa thiếu mã nêu ở "Cần xử lý".
  const shown = rows.filter((r) => r.link || (r.linkable && !r.startOutsideTerm && !r.missing));
  const sections = shown
    .map((r) => toSection(r, ctx))
    .sort(
      (a, b) =>
        Number(a.mode === 'OFF') - Number(b.mode === 'OFF') ||
        a.sectionCode.localeCompare(b.sectionCode),
    );
  const missingCode = rule.autoLink
    ? rows
        .filter((r) => matchCourse(r, rule.categoryIds, term) === 'NO_CODE' && !r.startOutsideTerm)
        .map((r) => ({
          moodleCourseId: r.moodleCourseId,
          fullname: r.fullname,
          idnumber: r.idnumber,
        }))
    : [];
  const categories = categoryOptions(rows, term);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return {
    sections,
    todo: buildTodo(sections, reviews, symbols, missingCode),
    rule: {
      ...rule,
      categoryNames: (rule.categoryIds ?? []).map((id) => names.get(id) ?? `Danh mục ${id}`),
    },
    categories,
  };
}

// ── Trang 1 lớp ─────────────────────────────────────────────────────────────────────────

export interface MoodleSectionDetailDto {
  termId: string;
  termName: string;
  closed: boolean;
  section: MoodleSectionDto;
  unknownStudents: { idnumber: string | null; email: string | null }[];
  leftStudents: { studentId: string; detectedAt: string }[];
  removedActivities: { kind: 'QUIZ' | 'ASSIGNMENT'; name: string; detectedAt: string }[];
  symbols: { acronym: string; description: string | null; mark: string; confirmedAt: string }[];
}

export async function getMoodleSectionDetail(
  linkId: string,
  client: MoodleClient | null,
): Promise<MoodleSectionDetailDto | null> {
  const ds = await getDataSource();
  const link = await ds
    .getRepository(MoodleCourseLink)
    .findOne({ where: { id: linkId }, relations: { term: true } });
  if (!link?.term) return null;
  const { sections } = await getMoodleOverview(link.termId, client);
  const section = sections.find((s) => s.linkId === linkId);
  if (!section) return null;
  const symbols = await ds.query<
    { acronym: string; description: string | null; mark: string; confirmedAt: Date }[]
  >(
    `SELECT acronym, description, mark, confirmed_at AS "confirmedAt" FROM attendance_status_maps
     WHERE term_id = $1 AND section_code = $2 ORDER BY acronym`,
    [link.termId, link.sectionCode],
  );
  return {
    termId: link.termId,
    termName: link.term.termName,
    closed: link.term.closedAt !== null,
    section,
    unknownStudents: link.unknownStudents.map((u) => ({
      idnumber: u.idnumber || null,
      email: u.email ?? null,
    })),
    leftStudents: link.leftStudents.map((s) => ({
      studentId: s.studentId,
      detectedAt: s.detectedAt,
    })),
    removedActivities: link.removedActivities.map((a) => ({
      kind: a.kind,
      name: a.name,
      detectedAt: a.detectedAt,
    })),
    symbols: symbols.map((s) => ({ ...s, confirmedAt: s.confirmedAt.toISOString() })),
  };
}
