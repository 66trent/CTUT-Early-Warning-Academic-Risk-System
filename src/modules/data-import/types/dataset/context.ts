import { randomUUID } from 'node:crypto';
import { type EntityManager, type EntityTarget, In, type ObjectLiteral } from 'typeorm';
import { AttendanceStatusMap } from '@/db/entities/attendance-status-map.entity';
import { type ImportBatch } from '@/db/entities/import-batch.entity';
import { Student } from '@/db/entities/student.entity';
import { Term } from '@/db/entities/term.entity';
import { type AttendanceMark, type DatasetSource, type LmsActivityType } from '@/db/enums';
import { ensureEnrollments } from '../../services/enrollment-sync';
import { type CardInput, type LoadResult, type RowError, type RowWarning } from '../definition';
import { type Audience } from './values';

/** Khóa ghép nhiều phần (lớp học phần, mã…) — `|` không có trong mã lớp học phần / MSSV. */
export const keyOf = (...parts: readonly string[]) => parts.join('|');

export interface DatasetSection {
  courseId: string;
  courseName: string;
  derivedCode: boolean;
  source: DatasetSource;
}

export interface DatasetActivity {
  type: LmsActivityType;
  audience: Audience | null;
  dueAt: string | null;
  maxScore: number | null;
}

/**
 * Ngữ cảnh của 1 lượt đọc lô bộ dữ liệu chuẩn (docs/rules/12): file sau tham chiếu dòng HỢP LỆ
 * của file trước trong CÙNG lô (buổi, bài, nhóm, tài liệu). Mỗi lượt đọc (xem trước / nạp) tạo
 * ngữ cảnh mới — kiểm tra lại toàn bộ khi xác nhận.
 */
export class DatasetContext {
  readonly sections = new Map<string, DatasetSection>();
  /** `lớp|nhóm` → MSSV thành viên. */
  readonly groups = new Map<string, Set<string>>();
  /** `lớp|mã buổi` → mã nhóm (null = cả lớp). */
  readonly sessions = new Map<string, { groupKey: string | null }>();
  /** `lớp|ký hiệu` → mô tả + trạng thái gợi ý. */
  readonly acronyms = new Map<
    string,
    {
      sectionCode: string;
      acronym: string;
      description: string | null;
      suggested: AttendanceMark | null;
    }
  >();
  readonly activities = new Map<string, DatasetActivity>();
  readonly resources = new Map<string, { audience: Audience | null }>();
  /** `lớp` → (tên file chuẩn → số dòng hợp lệ). */
  readonly counts = new Map<string, Map<string, number>>();
  private confirmedMarks: Map<string, AttendanceMark> | null = null;
  private term: Term | null = null;

  constructor(readonly loading: boolean) {}

  count(sectionCode: string, part: string): void {
    const bySection = this.counts.get(sectionCode) ?? new Map<string, number>();
    bySection.set(part, (bySection.get(part) ?? 0) + 1);
    this.counts.set(sectionCode, bySection);
  }

  /** Em có thuộc đối tượng áp dụng không (null = cả lớp). */
  inAudience(sectionCode: string, audience: Audience | null, studentId: string): boolean {
    if (!audience) return true;
    if (audience.students.includes(studentId)) return true;
    return audience.groups.some((g) => this.groups.get(keyOf(sectionCode, g))?.has(studentId));
  }

  async getTerm(em: EntityManager, batch: ImportBatch): Promise<Term> {
    this.term ??= await em.findOneByOrFail(Term, { termId: batch.termId ?? '' });
    return this.term;
  }

  /** Ghép ký hiệu đã xác nhận của học kỳ (`lớp|ký hiệu` → trạng thái), đọc 1 lần / lượt. */
  async getConfirmedMarks(
    em: EntityManager,
    batch: ImportBatch,
  ): Promise<Map<string, AttendanceMark>> {
    if (!this.confirmedMarks) {
      const rows = await em.find(AttendanceStatusMap, {
        select: { sectionCode: true, acronym: true, mark: true },
        where: { termId: batch.termId ?? '' },
      });
      this.confirmedMarks = new Map(rows.map((r) => [keyOf(r.sectionCode, r.acronym), r.mark]));
    }
    return this.confirmedMarks;
  }
}

/** Dòng có lớp học phần. */
export interface SectionRow {
  sectionCode: string;
}

/** Dòng có lớp học phần + sinh viên. */
export interface StudentRow extends SectionRow {
  studentId: string;
}

export function sectionMissing(sectionCode: string): RowError {
  return {
    reason: 'INVALID_FORMAT',
    detail: `Lớp học phần ${sectionCode} không có trong lop-hoc-phan.csv (hoặc dòng đó bị lỗi).`,
  };
}

export function referenceMissing(label: string, key: string, file: string): RowError {
  return {
    reason: 'INVALID_FORMAT',
    detail: `${label} "${key}" không có trong ${file} (hoặc dòng đó bị lỗi).`,
  };
}

export function notInAudience(studentId: string, what: string): RowError {
  return {
    reason: 'NOT_IN_AUDIENCE',
    detail: `Sinh viên ${studentId} không thuộc nhóm / danh sách áp dụng của ${what}.`,
  };
}

/** MSSV đã có trong danh sách sinh viên (KHÔNG tự tạo — docs/rules/00). */
export async function knownStudents(
  em: EntityManager,
  ids: Iterable<string>,
): Promise<Set<string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Set();
  const rows = await em.find(Student, {
    select: { studentId: true },
    where: { studentId: In(unique) },
  });
  return new Set(rows.map((s) => s.studentId));
}

export function studentMissing(studentId: string): RowError {
  return {
    reason: 'STUDENT_NOT_FOUND',
    detail: `Sinh viên ${studentId} chưa có trong danh sách, nhập danh sách sinh viên trước.`,
  };
}

/**
 * Đối chiếu chung: lớp học phần có trong lô, sinh viên (nếu dòng có) đã có, rồi kiểm tra riêng.
 * `studentsOf` trả mọi MSSV dòng nhắc tới (cột `mssv`, danh sách áp dụng).
 */
export async function checkDatasetRows<T extends SectionRow>(
  rows: readonly T[],
  em: EntityManager,
  ctx: DatasetContext,
  studentsOf: (row: T) => readonly string[],
  extra: (row: T) => RowError | null,
): Promise<Map<number, RowError>> {
  const known = await knownStudents(
    em,
    rows.flatMap((r) => studentsOf(r)),
  );
  const errors = new Map<number, RowError>();
  rows.forEach((row, i) => {
    const error = !ctx.sections.has(row.sectionCode)
      ? sectionMissing(row.sectionCode)
      : (studentsOf(row)
          .filter((s) => !known.has(s))
          .map(studentMissing)[0] ?? extra(row));
    if (error) errors.set(i, error);
  });
  return errors;
}

/** Thẻ nhận diện học phần cho dòng có sinh viên (số sinh viên, lớp sinh hoạt — docs/rules/12). */
/** Thẻ học phần cho dòng không gắn sinh viên (buổi, bài, nhóm…) — để bảng file ghi đúng học phần. */
export function describeSectionRow(row: SectionRow, ctx: DatasetContext): CardInput | null {
  return describeStudentRow({ ...row, studentId: '' }, ctx);
}

export function describeStudentRow(row: StudentRow, ctx: DatasetContext): CardInput | null {
  const section = ctx.sections.get(row.sectionCode);
  if (!section) return null;
  return {
    courseId: section.courseId,
    courseName: section.courseName,
    derivedCode: section.derivedCode,
    sectionCode: row.sectionCode,
    studentId: row.studentId,
  };
}

/**
 * Tìm hoặc tạo `Enrollment` cho các cặp (lớp học phần, MSSV) — học phần lấy từ `lop-hoc-phan.csv`.
 * Trả hàm tra `enrollmentId` theo (lớp, MSSV).
 */
export async function enrollmentsFor(
  em: EntityManager,
  batch: ImportBatch,
  ctx: DatasetContext,
  pairs: readonly StudentRow[],
): Promise<(sectionCode: string, studentId: string) => string> {
  const rows = pairs.flatMap((p) => {
    const section = ctx.sections.get(p.sectionCode);
    return section
      ? [
          {
            studentId: p.studentId,
            courseId: section.courseId,
            derivedCode: section.derivedCode,
            sectionCode: p.sectionCode,
            courseName: section.courseName,
            givenName: null,
            termCode: null,
          },
        ]
      : [];
  });
  const map =
    rows.length > 0 ? await ensureEnrollments(em, batch, rows) : new Map<string, string>();
  return (sectionCode, studentId) => {
    const courseId = ctx.sections.get(sectionCode)?.courseId ?? '';
    const id = map.get(keyOf(studentId, courseId));
    if (!id) throw new Error(`Thiếu Enrollment ${studentId} ${courseId}`);
    return id;
  };
}

/** Giá trị 1 cột để so sánh "không đổi" (Date theo mốc thời gian, undefined = null). */
function comparable(value: unknown): unknown {
  if (value instanceof Date) return value.getTime();
  return value ?? null;
}

export function sameValues(current: ObjectLiteral, values: ObjectLiteral): boolean {
  return Object.keys(values).every((key) => comparable(current[key]) === comparable(values[key]));
}

/** Bảng mà lô bộ dữ liệu chuẩn ghi — khóa tiền tố trong `createdKeys` (`<bảng>:<id>`). */
export type DatasetTableKey =
  | 'section_source_coverages'
  | 'section_groups'
  | 'section_group_members'
  | 'class_sessions'
  | 'session_attendances'
  | 'lms_activities'
  | 'content_audiences'
  | 'lms_due_overrides'
  | 'lms_quiz_attempts'
  | 'lms_assignment_submissions'
  | 'lms_grades'
  | 'learning_resources'
  | 'resource_views'
  | 'daily_activities';

/**
 * Upsert theo khóa nghiệp vụ (docs/rules/10): chưa có → thêm (ghi `createdKeys`), khác → cập nhật
 * (gắn lô mới), giống → không đổi. Trả khóa → id. Không bao giờ xóa.
 */
export async function upsertByKey<E extends { id: string; importBatchId: string }>(
  em: EntityManager,
  entity: EntityTarget<E>,
  table: DatasetTableKey,
  items: readonly { key: string; values: Partial<E> }[],
  existing: readonly E[],
  keyOfEntity: (e: E) => string,
  batch: ImportBatch,
  result: LoadResult,
): Promise<Map<string, string>> {
  const byKey = new Map(existing.map((e) => [keyOfEntity(e), e]));
  const ids = new Map<string, string>();
  const inserts: Partial<E>[] = [];
  for (const { key, values } of items) {
    const current = byKey.get(key);
    if (!current) {
      const id = randomUUID();
      inserts.push({ ...values, id, importBatchId: batch.id });
      result.createdKeys.push(`${table}:${id}`);
      ids.set(key, id);
    } else {
      ids.set(key, current.id);
      if (sameValues(current, values)) {
        result.unchanged += 1;
      } else {
        await em.update(entity, current.id, { ...values, importBatchId: batch.id } as never);
        result.updated += 1;
      }
    }
  }
  if (inserts.length > 0) {
    await em.insert(entity, inserts as never);
    result.inserted += inserts.length;
  }
  return ids;
}

export const emptyLoad = (): LoadResult => ({
  inserted: 0,
  updated: 0,
  unchanged: 0,
  createdKeys: [],
});

/** Gom cảnh báo không chặn (giữ chữ ký `warn` của khung nhập). */
export type Warn = (index: number, warning: RowWarning) => void;
