import { type EntityManager, type EntityTarget, In } from 'typeorm';
import { AttendanceStatusMap } from '@/db/entities/attendance-status-map.entity';
import { ClassSession } from '@/db/entities/class-session.entity';
import { ContentAudience } from '@/db/entities/content-audience.entity';
import { DailyActivity } from '@/db/entities/daily-activity.entity';
import { type ImportBatch } from '@/db/entities/import-batch.entity';
import { LearningResource } from '@/db/entities/learning-resource.entity';
import { LmsActivity } from '@/db/entities/lms-activity.entity';
import { LmsAssignmentSubmission } from '@/db/entities/lms-assignment-submission.entity';
import { LmsDueOverride } from '@/db/entities/lms-due-override.entity';
import { LmsGrade } from '@/db/entities/lms-grade.entity';
import { LmsQuizAttempt } from '@/db/entities/lms-quiz-attempt.entity';
import { ResourceView } from '@/db/entities/resource-view.entity';
import { SectionGroupMember } from '@/db/entities/section-group-member.entity';
import { SectionGroup } from '@/db/entities/section-group.entity';
import { SectionSourceCoverage } from '@/db/entities/section-source-coverage.entity';
import { SessionAttendance } from '@/db/entities/session-attendance.entity';
import { FileRejectedError } from '../../parsing/errors';
import { deleteOrphanEnrollments } from '../../services/enrollment-sync';
import { readSummary } from '../../services/import-summary';
import {
  type DatasetImportDefinition,
  type DatasetSummary,
  type ImportTypeDefinition,
} from '../definition';
import {
  DatasetContext,
  type DatasetTableKey,
  describeSectionRow,
  keyOf,
  type SectionRow,
} from './context';
import { type DatasetPart } from './part';
import { activityPart } from './parts/activity.part';
import { attendancePart } from './parts/attendance.part';
import { dailyActivityPart } from './parts/daily-activity.part';
import { dueOverridePart } from './parts/due-override.part';
import { enrollmentPart } from './parts/enrollment.part';
import { gradePart } from './parts/grade.part';
import { groupPart } from './parts/group.part';
import { quizAttemptPart } from './parts/quiz-attempt.part';
import { resourcePart } from './parts/resource.part';
import { resourceViewPart } from './parts/resource-view.part';
import { sectionPart } from './parts/section.part';
import { sessionPart } from './parts/session.part';
import { statusMapPart } from './parts/status-map.part';
import { submissionPart } from './parts/submission.part';

/** 14 file của bộ dữ liệu chuẩn, theo THỨ TỰ NẠP (file sau tham chiếu file trước — docs/rules/12). */
export const DATASET_PARTS: readonly DatasetPart<SectionRow>[] = [
  sectionPart,
  enrollmentPart,
  groupPart,
  sessionPart,
  statusMapPart,
  attendancePart,
  activityPart,
  dueOverridePart,
  quizAttemptPart,
  submissionPart,
  gradePart,
  resourcePart,
  resourceViewPart,
  dailyActivityPart,
];

export const DATASET_TEMPLATE_DIR = '/templates/bo-du-lieu-chuan';

/**
 * Nhận diện file theo tên: tên (bỏ đuôi, chữ thường) bằng tên chuẩn hoặc chứa tên chuẩn như 1
 * cụm riêng, VD `buoi-hoc.csv`, `010100240802_buoi-hoc.csv`. Nhiều tên khớp → tên dài nhất
 * (`nop-bai` thắng `bai`).
 */
export function matchDatasetPart(fileName: string): DatasetPart<SectionRow> | null {
  const base = fileName
    .toLowerCase()
    .replace(/\.(csv|xlsx)$/, '')
    .replace(/[\s_]+/g, '-');
  const matches = DATASET_PARTS.filter((p) =>
    new RegExp(`(^|[^a-z0-9-]|-)${p.key}($|[^a-z0-9-]|-)`).test(base),
  );
  return matches.sort((a, b) => b.key.length - a.key.length)[0] ?? null;
}

/** Bọc 1 loại file thành `ImportTypeDefinition` để khung nhập đọc như mọi loại khác. */
function bindPart(
  part: DatasetPart<SectionRow>,
  ctx: DatasetContext,
): ImportTypeDefinition<unknown> {
  const hasConsistency = part.consistency !== undefined;
  return {
    dataType: 'COURSE_DATASET',
    label: part.label,
    requiresTerm: true,
    requiredColumns: part.requiredColumns,
    optionalColumns: part.optionalColumns,
    templatePath: `${DATASET_TEMPLATE_DIR}/${part.key}.csv`,
    parseRow: (record, options) => part.parseRow(record, options),
    uniqueKeys: (row) => part.uniqueKeys(row as SectionRow).map((k) => `${part.key}:${k}`),
    ...(hasConsistency
      ? {
          consistency: (row: unknown) => {
            const c = part.consistency!(row as SectionRow);
            return { ...c, key: `${part.key}:${c.key}` };
          },
        }
      : {}),
    checkReferences: (rows, em, batch, warn) =>
      part.checkReferences(rows as SectionRow[], em, batch, ctx, warn),
    accept: (row) => {
      part.accept?.(row as SectionRow, ctx);
      ctx.count((row as SectionRow).sectionCode, part.key);
    },
    describe: (row) =>
      part.describe
        ? part.describe(row as SectionRow, ctx)
        : describeSectionRow(row as SectionRow, ctx),
    load: (rows, em, batch) => part.load(rows as SectionRow[], em, batch, ctx),
    rollback: () => Promise.resolve(null),
  };
}

function summarize(ctx: DatasetContext): DatasetSummary {
  return {
    sections: [...ctx.sections]
      .map(([sectionCode, s]) => ({
        sectionCode,
        courseId: s.courseId,
        courseName: s.courseName,
        counts: Object.fromEntries(ctx.counts.get(sectionCode) ?? []),
      }))
      .sort((a, b) => a.sectionCode.localeCompare(b.sectionCode))
      .slice(0, 50),
    statusMaps: [...ctx.acronyms.values()]
      .map((a) => ({
        sectionCode: a.sectionCode,
        acronym: a.acronym,
        description: a.description,
        suggested: a.suggested,
      }))
      .slice(0, 500),
  };
}

/** Ký hiệu của lô chưa có trong bảng ghép đã xác nhận. */
export async function unconfirmedAcronyms(
  em: EntityManager,
  batch: ImportBatch,
): Promise<DatasetSummary['statusMaps']> {
  const maps = readSummary(batch.summary).dataset?.statusMaps ?? [];
  if (maps.length === 0) return [];
  const confirmed = await em.find(AttendanceStatusMap, {
    select: { sectionCode: true, acronym: true },
    where: {
      termId: batch.termId ?? '',
      sectionCode: In([...new Set(maps.map((m) => m.sectionCode))]),
    },
  });
  const known = new Set(confirmed.map((c) => keyOf(c.sectionCode, c.acronym)));
  return maps.filter((m) => !known.has(keyOf(m.sectionCode, m.acronym)));
}

/** Thứ tự XÓA khi hoàn tác: bảng con trước bảng cha. */
const ROLLBACK_ORDER: readonly [DatasetTableKey, EntityTarget<{ importBatchId: string }>][] = [
  ['content_audiences', ContentAudience],
  ['session_attendances', SessionAttendance],
  ['lms_due_overrides', LmsDueOverride],
  ['lms_quiz_attempts', LmsQuizAttempt],
  ['lms_assignment_submissions', LmsAssignmentSubmission],
  ['lms_grades', LmsGrade],
  ['resource_views', ResourceView],
  ['daily_activities', DailyActivity],
  ['section_group_members', SectionGroupMember],
  ['class_sessions', ClassSession],
  ['lms_activities', LmsActivity],
  ['learning_resources', LearningResource],
  ['section_groups', SectionGroup],
  ['section_source_coverages', SectionSourceCoverage],
];

/**
 * Hoàn tác lô bộ dữ liệu chuẩn (docs/rules/12): MỌI dòng mang `importBatchId` của lô phải là dòng
 * lô tạo (lô không cập nhật dòng cũ, chưa bị lô sau ghi đè) → xóa theo thứ tự con trước cha, rồi
 * xóa Enrollment mồ côi. Bảng ghép ký hiệu là cấu hình, giữ nguyên.
 */
async function rollbackDataset(
  createdKeys: readonly string[],
  em: EntityManager,
  batch: ImportBatch,
): Promise<string | null> {
  const created = new Map<string, string[]>();
  for (const key of createdKeys) {
    const [table = '', id = ''] = key.split(':');
    created.set(table, [...(created.get(table) ?? []), id]);
  }
  for (const [table, entity] of ROLLBACK_ORDER) {
    const owned = await em.count(entity, { where: { importBatchId: batch.id } });
    if (owned !== (created.get(table)?.length ?? 0)) {
      return 'Đợt nhập đã cập nhật dữ liệu có sẵn, hoặc dữ liệu đã được đợt nhập sau cập nhật, nên không hoàn tác được. Hãy nhập bộ dữ liệu đúng để sửa.';
    }
  }
  for (const [table, entity] of ROLLBACK_ORDER) {
    const ids = created.get(table) ?? [];
    if (ids.length > 0) await em.delete(entity, { importBatchId: batch.id });
  }
  await deleteOrphanEnrollments(em, batch.id);
  return null;
}

export const datasetImport: DatasetImportDefinition = {
  kind: 'dataset',
  dataType: 'COURSE_DATASET',
  label: 'Bộ dữ liệu chuẩn (theo buổi)',
  requiresTerm: true,
  templatePath: `${DATASET_TEMPLATE_DIR}.zip`,

  plan(files, { load }) {
    const ctx = new DatasetContext(load);
    const planned = files.map((f) => {
      const part = matchDatasetPart(f.fileName);
      if (!part) {
        throw new FileRejectedError(
          `Không nhận ra file "${f.fileName}". Tên file phải là 1 trong: ${DATASET_PARTS.map((p) => `${p.key}.csv`).join(', ')} (được thêm mã lớp học phần phía trước, VD 010100240802_buoi-hoc.csv).`,
        );
      }
      return { fileOrder: f.fileOrder, part };
    });
    if (!planned.some((p) => p.part === sectionPart)) {
      throw new FileRejectedError(
        'Thiếu file lop-hoc-phan.csv — mọi file khác của bộ dữ liệu tham chiếu lớp học phần trong file này.',
      );
    }
    const order = (p: DatasetPart<SectionRow>) => DATASET_PARTS.indexOf(p);
    const bound = new Map(DATASET_PARTS.map((p) => [p, bindPart(p, ctx)]));
    return {
      files: planned
        .sort((a, b) => order(a.part) - order(b.part) || a.fileOrder - b.fileOrder)
        .map((p) => ({
          fileOrder: p.fileOrder,
          def: bound.get(p.part) as ImportTypeDefinition<unknown>,
        })),
      summarize: () => Promise.resolve(summarize(ctx)),
    };
  },

  async confirmBlocker(batch, em) {
    const pending = await unconfirmedAcronyms(em, batch);
    if (pending.length === 0) return null;
    const list = pending
      .slice(0, 5)
      .map((p) => `${p.acronym} (${p.sectionCode})`)
      .join(', ');
    return `Còn ${pending.length} ký hiệu điểm danh chưa xác nhận: ${list}. Hãy xác nhận ở mục "Ký hiệu điểm danh" trước khi nhập.`;
  },

  rollback: rollbackDataset,
};
