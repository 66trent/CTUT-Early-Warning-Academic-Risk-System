import { In } from 'typeorm';
import { LmsAssignmentSubmission } from '@/db/entities/lms-assignment-submission.entity';
import { LmsActivityType, SubmissionStatus } from '@/db/enums';
import {
  checkDatasetRows,
  describeStudentRow,
  emptyLoad,
  enrollmentsFor,
  keyOf,
  upsertByKey,
} from '../context';
import { parseWith, reject, take, toDate, type DatasetPart } from '../part';
import { optionalInstant, parseKey, parseSectionCode, parseStudentId } from '../values';
import { type ActivityRefRow, activityIdsFor, checkActivityRef } from './activity-ref';

export interface SubmissionDatasetRow extends ActivityRefRow {
  firstSubmittedAt: string | null;
  lastModifiedAt: string | null;
}

/**
 * `nop-bai.csv` — bài nộp (lần nộp đầu + lần sửa cuối, từ nhật ký). Bản 3 KHÔNG có dòng "không
 * nộp" — rule-engine suy ra; `status` chỉ để hiển thị (so hạn chung), luật tính lại theo hạn của em.
 */
export const submissionPart: DatasetPart<SubmissionDatasetRow> = {
  key: 'nop-bai',
  label: 'Nộp bài',
  requiredColumns: ['ma_lop_hoc_phan', 'mssv', 'ma_bai'],
  optionalColumns: ['nop_lan_dau', 'sua_lan_cuoi'],

  parseRow: (r) =>
    parseWith(() => {
      const row: SubmissionDatasetRow = {
        sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
        studentId: take(parseStudentId(r.mssv)),
        activityKey: take(parseKey(r.ma_bai, 'Mã bài', 100)),
        firstSubmittedAt: take(optionalInstant(r.nop_lan_dau)),
        lastModifiedAt: take(optionalInstant(r.sua_lan_cuoi)),
      };
      if (!row.firstSubmittedAt && !row.lastModifiedAt) {
        reject('INVALID_FORMAT', 'Cần ít nhất 1 trong 2 cột nop_lan_dau, sua_lan_cuoi.');
      }
      if (row.firstSubmittedAt && row.lastModifiedAt && row.lastModifiedAt < row.firstSubmittedAt) {
        reject('OUT_OF_RANGE', 'Lần sửa cuối trước lần nộp đầu.');
      }
      return row;
    }),

  uniqueKeys: (row) => [keyOf(row.sectionCode, row.studentId, row.activityKey)],

  checkReferences: (rows, em, _batch, ctx) =>
    checkDatasetRows(
      rows,
      em,
      ctx,
      (r) => [r.studentId],
      (row) => {
        const ref = checkActivityRef(row, ctx, LmsActivityType.ASSIGNMENT);
        return 'error' in ref ? ref.error : null;
      },
    ),

  describe: describeStudentRow,

  async load(rows, em, batch, ctx) {
    const enrollmentOf = await enrollmentsFor(em, batch, ctx, rows);
    const activityOf = await activityIdsFor(em, batch, ctx, rows);
    const items = rows.map((r) => {
      const first = toDate(r.firstSubmittedAt ?? r.lastModifiedAt);
      const due = toDate(ctx.activities.get(keyOf(r.sectionCode, r.activityKey))?.dueAt ?? null);
      const values = {
        enrollmentId: enrollmentOf(r.sectionCode, r.studentId),
        activityId: activityOf(r.sectionCode, r.activityKey),
        status: due && first && first > due ? SubmissionStatus.LATE : SubmissionStatus.ON_TIME,
        submittedAt: toDate(r.lastModifiedAt ?? r.firstSubmittedAt),
        firstSubmittedAt: toDate(r.firstSubmittedAt),
      };
      return { key: keyOf(values.enrollmentId, values.activityId), values };
    });
    const existing = await em.find(LmsAssignmentSubmission, {
      where: { activityId: In([...new Set(items.map((i) => i.values.activityId))]) },
    });
    const result = emptyLoad();
    await upsertByKey(
      em,
      LmsAssignmentSubmission,
      'lms_assignment_submissions',
      items,
      existing,
      (e) => keyOf(e.enrollmentId, e.activityId),
      batch,
      result,
    );
    return result;
  },
};
