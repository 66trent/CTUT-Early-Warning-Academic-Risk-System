import { In } from 'typeorm';
import { LmsDueOverride } from '@/db/entities/lms-due-override.entity';
import { SectionGroup } from '@/db/entities/section-group.entity';
import {
  checkDatasetRows,
  emptyLoad,
  enrollmentsFor,
  keyOf,
  notInAudience,
  referenceMissing,
  type SectionRow,
  upsertByKey,
} from '../context';
import { parseWith, reject, take, toDate, type DatasetPart } from '../part';
import {
  optionalInstant,
  parseInstant,
  parseKey,
  parseSectionCode,
  parseStudentId,
} from '../values';
import { activityIdsFor } from './activity-ref';

export interface DueOverrideDatasetRow extends SectionRow {
  activityKey: string;
  /** Đúng 1 trong 2: nhóm hoặc sinh viên. */
  groupKey: string | null;
  studentId: string | null;
  dueAt: string;
  setAt: string | null;
}

/**
 * `han-rieng.csv` — hạn riêng theo nhóm / gia hạn cá nhân (`LmsDueOverride`). Thứ tự áp dụng:
 * cá nhân > nhóm > hạn chung (rule-engine, docs/rules/08).
 */
export const dueOverridePart: DatasetPart<DueOverrideDatasetRow> = {
  key: 'han-rieng',
  label: 'Hạn riêng',
  requiredColumns: ['ma_lop_hoc_phan', 'ma_bai', 'han_nop'],
  optionalColumns: ['ma_nhom', 'mssv', 'dat_luc'],

  parseRow: (r) =>
    parseWith(() => {
      const group = (r.ma_nhom ?? '').trim();
      const student = (r.mssv ?? '').trim();
      if (Boolean(group) === Boolean(student)) {
        reject(
          'INVALID_FORMAT',
          'Ghi đúng 1 trong 2 cột: ma_nhom (hạn theo nhóm) hoặc mssv (gia hạn cá nhân).',
        );
      }
      return {
        sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
        activityKey: take(parseKey(r.ma_bai, 'Mã bài', 100)),
        groupKey: group ? take(parseKey(group, 'Mã nhóm', 100)) : null,
        studentId: student ? take(parseStudentId(student)) : null,
        dueAt: take(parseInstant(r.han_nop ?? '')),
        setAt: take(optionalInstant(r.dat_luc)),
      };
    }),

  uniqueKeys: (row) => [
    keyOf(
      row.sectionCode,
      row.activityKey,
      row.groupKey ? `nhom:${row.groupKey}` : `mssv:${row.studentId ?? ''}`,
    ),
  ],

  checkReferences: (rows, em, _batch, ctx) =>
    checkDatasetRows(
      rows,
      em,
      ctx,
      (r) => (r.studentId ? [r.studentId] : []),
      (row) => {
        const activity = ctx.activities.get(keyOf(row.sectionCode, row.activityKey));
        if (!activity) return referenceMissing('Bài', row.activityKey, 'bai.csv');
        if (row.groupKey && !ctx.groups.has(keyOf(row.sectionCode, row.groupKey))) {
          return referenceMissing('Nhóm', row.groupKey, 'nhom.csv');
        }
        if (row.studentId && !ctx.inAudience(row.sectionCode, activity.audience, row.studentId)) {
          return notInAudience(row.studentId, `bài ${row.activityKey}`);
        }
        return null;
      },
    ),

  async load(rows, em, batch, ctx) {
    const activityOf = await activityIdsFor(em, batch, ctx, rows);
    const personal = rows.flatMap((r) =>
      r.studentId ? [{ sectionCode: r.sectionCode, studentId: r.studentId }] : [],
    );
    const enrollmentOf = await enrollmentsFor(em, batch, ctx, personal);
    const groups = await em.find(SectionGroup, {
      select: { id: true, sectionCode: true, groupKey: true },
      where: {
        termId: batch.termId ?? '',
        sectionCode: In([...new Set(rows.map((r) => r.sectionCode))]),
      },
    });
    const groupId = new Map(groups.map((g) => [keyOf(g.sectionCode, g.groupKey), g.id]));
    const items = rows.map((r) => {
      const values = {
        activityId: activityOf(r.sectionCode, r.activityKey),
        groupId: r.groupKey ? (groupId.get(keyOf(r.sectionCode, r.groupKey)) ?? null) : null,
        enrollmentId: r.studentId ? enrollmentOf(r.sectionCode, r.studentId) : null,
        dueAt: new Date(r.dueAt),
        setAt: toDate(r.setAt),
      };
      return {
        key: keyOf(values.activityId, values.groupId ?? '-', values.enrollmentId ?? '-'),
        values,
      };
    });
    const existing = await em.find(LmsDueOverride, {
      where: { activityId: In([...new Set(items.map((i) => i.values.activityId))]) },
    });
    const result = emptyLoad();
    await upsertByKey(
      em,
      LmsDueOverride,
      'lms_due_overrides',
      items,
      existing,
      (e) => keyOf(e.activityId, e.groupId ?? '-', e.enrollmentId ?? '-'),
      batch,
      result,
    );
    return result;
  },
};
