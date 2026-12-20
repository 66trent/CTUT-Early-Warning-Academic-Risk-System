import { In } from 'typeorm';
import { LmsActivity } from '@/db/entities/lms-activity.entity';
import { LmsActivityType } from '@/db/enums';
import { stripDiacritics } from '../../../parsing/values';
import { dueOutsideTerm, isWithinTerm } from '../../academic-row';
import { checkDatasetRows, emptyLoad, keyOf, type SectionRow, upsertByKey } from '../context';
import { parseWith, reject, take, toDate, type DatasetPart } from '../part';
import {
  type Audience,
  optionalInstant,
  parseAudience,
  parseKey,
  parseNonNegative,
  parseSectionCode,
  parseText,
} from '../values';
import { audienceError, loadAudiences } from './audience';

export interface ActivityDatasetRow extends SectionRow {
  activityKey: string;
  activityType: LmsActivityType;
  name: string;
  dueAt: string | null;
  opensAt: string | null;
  addedAt: string | null;
  maxScore: number | null;
  audience: Audience | null;
  sourceRef: string | null;
}

const TYPE_ALIASES: Record<string, LmsActivityType> = {
  quiz: LmsActivityType.QUIZ,
  trac_nghiem: LmsActivityType.QUIZ,
  assignment: LmsActivityType.ASSIGNMENT,
  nop_bai: LmsActivityType.ASSIGNMENT,
};

/**
 * `bai.csv` — bài trắc nghiệm / nộp bài của lớp học phần: mã ổn định (ID number giảng viên đặt,
 * không có thì loại + tên + hạn), hạn chung, giờ mở, lúc thêm, điểm tối đa, áp dụng cho ai.
 */
export const activityPart: DatasetPart<ActivityDatasetRow> = {
  key: 'bai',
  label: 'Bài',
  requiredColumns: ['ma_lop_hoc_phan', 'ma_bai', 'loai', 'ten_bai'],
  optionalColumns: ['han_nop', 'mo_tu', 'them_luc', 'diem_toi_da', 'ap_dung', 'ma_nguon'],

  parseRow: (r) =>
    parseWith(() => {
      const type =
        TYPE_ALIASES[
          stripDiacritics(r.loai ?? '')
            .trim()
            .replace(/[\s-]+/g, '_')
        ];
      if (!type)
        reject('INVALID_FORMAT', 'Loại bài phải là QUIZ (trắc nghiệm) hoặc ASSIGNMENT (nộp bài).');
      const name = take(parseText(r.ten_bai, 'Tên bài', 200));
      if (!name) reject('INVALID_FORMAT', 'Tên bài không được để trống.');
      const max = (r.diem_toi_da ?? '').trim();
      const ref = (r.ma_nguon ?? '').trim();
      const row: ActivityDatasetRow = {
        sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
        activityKey: take(parseKey(r.ma_bai, 'Mã bài', 100)),
        activityType: type,
        name,
        dueAt: take(optionalInstant(r.han_nop)),
        opensAt: take(optionalInstant(r.mo_tu)),
        addedAt: take(optionalInstant(r.them_luc)),
        maxScore: max ? take(parseNonNegative(max, 'Điểm tối đa')) : null,
        audience: take(parseAudience(r.ap_dung)),
        sourceRef: ref ? take(parseKey(ref, 'Mã nguồn', 50)) : null,
      };
      if (row.maxScore === 0) reject('OUT_OF_RANGE', 'Điểm tối đa phải lớn hơn 0.');
      if (row.opensAt && row.dueAt && row.opensAt > row.dueAt) {
        reject('OUT_OF_RANGE', 'Giờ cho nộp từ sau hạn nộp.');
      }
      return row;
    }),

  uniqueKeys: (row) => [keyOf(row.sectionCode, row.activityKey)],

  async checkReferences(rows, em, batch, ctx) {
    const term = await ctx.getTerm(em, batch);
    return checkDatasetRows(
      rows,
      em,
      ctx,
      (r) => r.audience?.students ?? [],
      (row) =>
        row.dueAt && !isWithinTerm(new Date(row.dueAt), term)
          ? dueOutsideTerm(row.dueAt, term)
          : audienceError(row.sectionCode, row.audience, ctx),
    );
  },

  accept(row, ctx) {
    ctx.activities.set(keyOf(row.sectionCode, row.activityKey), {
      type: row.activityType,
      audience: row.audience,
      dueAt: row.dueAt,
      maxScore: row.maxScore,
    });
  },

  async load(rows, em, batch, ctx) {
    const termId = batch.termId ?? '';
    const existing = await em.find(LmsActivity, {
      where: { termId, sectionCode: In([...new Set(rows.map((r) => r.sectionCode))]) },
    });
    const result = emptyLoad();
    const keyOfActivity = (a: Pick<LmsActivity, 'sectionCode' | 'activityType' | 'activityKey'>) =>
      keyOf(a.sectionCode, a.activityType, a.activityKey);
    const ids = await upsertByKey(
      em,
      LmsActivity,
      'lms_activities',
      rows.map((r) => ({
        key: keyOfActivity(r),
        values: {
          courseId: ctx.sections.get(r.sectionCode)?.courseId ?? '',
          termId,
          sectionCode: r.sectionCode,
          activityType: r.activityType,
          activityKey: r.activityKey,
          activityName: r.name,
          dueAt: toDate(r.dueAt),
          opensAt: toDate(r.opensAt),
          addedAt: toDate(r.addedAt),
          maxScore: r.maxScore,
          restricted: r.audience !== null,
          sourceRef: r.sourceRef,
        },
      })),
      existing,
      keyOfActivity,
      batch,
      result,
    );
    await loadAudiences(
      em,
      batch,
      ctx,
      'activityId',
      rows.map((r) => ({
        sectionCode: r.sectionCode,
        audience: r.audience,
        targetId: ids.get(keyOfActivity(r)) ?? '',
      })),
      result,
    );
    return result;
  },
};
