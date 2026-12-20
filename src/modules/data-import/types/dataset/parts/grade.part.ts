import { In } from 'typeorm';
import { LmsGrade } from '@/db/entities/lms-grade.entity';
import {
  checkDatasetRows,
  describeStudentRow,
  emptyLoad,
  enrollmentsFor,
  keyOf,
  upsertByKey,
} from '../context';
import { parseWith, reject, take, toDate, type DatasetPart } from '../part';
import {
  optionalInstant,
  parseKey,
  parseNonNegative,
  parseSectionCode,
  parseStudentId,
} from '../values';
import { type ActivityRefRow, activityIdsFor, checkActivityRef } from './activity-ref';

export interface GradeDatasetRow extends ActivityRefRow {
  score: number;
  maxScore: number | null;
  gradedAt: string | null;
}

/**
 * `diem-bai.csv` — điểm 1 bài của 1 em (sổ điểm). Ô trống / "-" = chưa có điểm → lệnh ghép KHÔNG
 * ghi dòng. `cham_luc` trống → rule-engine không dùng điểm đó (chống rò rỉ, docs/rules/08).
 */
export const gradePart: DatasetPart<GradeDatasetRow> = {
  key: 'diem-bai',
  label: 'Điểm bài',
  requiredColumns: ['ma_lop_hoc_phan', 'mssv', 'ma_bai', 'diem'],
  optionalColumns: ['diem_toi_da', 'cham_luc'],

  parseRow: (r) =>
    parseWith(() => {
      const max = (r.diem_toi_da ?? '').trim();
      const row: GradeDatasetRow = {
        sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
        studentId: take(parseStudentId(r.mssv)),
        activityKey: take(parseKey(r.ma_bai, 'Mã bài', 100)),
        score: take(parseNonNegative(r.diem, 'Điểm (ô trống = chưa có điểm, bỏ dòng)')),
        maxScore: max ? take(parseNonNegative(max, 'Điểm tối đa')) : null,
        gradedAt: take(optionalInstant(r.cham_luc)),
      };
      if (row.maxScore === 0) reject('OUT_OF_RANGE', 'Điểm tối đa phải lớn hơn 0.');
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
        const ref = checkActivityRef(row, ctx);
        if ('error' in ref) return ref.error;
        const max = row.maxScore ?? ref.activity.maxScore;
        return max !== null && row.score > max
          ? { reason: 'OUT_OF_RANGE', detail: `Điểm ${row.score} vượt điểm tối đa ${max}.` }
          : null;
      },
    ),

  describe: describeStudentRow,

  async load(rows, em, batch, ctx) {
    const enrollmentOf = await enrollmentsFor(em, batch, ctx, rows);
    const activityOf = await activityIdsFor(em, batch, ctx, rows);
    const items = rows.map((r) => {
      const values = {
        enrollmentId: enrollmentOf(r.sectionCode, r.studentId),
        activityId: activityOf(r.sectionCode, r.activityKey),
        score: r.score,
        maxScore: r.maxScore,
        gradedAt: toDate(r.gradedAt),
        source:
          ctx.sections.get(r.sectionCode)?.source === 'MOODLE_WS'
            ? ('MOODLE_WS' as const)
            : ('GRADEBOOK' as const),
      };
      return { key: keyOf(values.enrollmentId, values.activityId), values };
    });
    const existing = await em.find(LmsGrade, {
      where: { activityId: In([...new Set(items.map((i) => i.values.activityId))]) },
    });
    const result = emptyLoad();
    await upsertByKey(
      em,
      LmsGrade,
      'lms_grades',
      items,
      existing,
      (e) => keyOf(e.enrollmentId, e.activityId),
      batch,
      result,
    );
    return result;
  },
};
