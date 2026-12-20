import { In } from 'typeorm';
import { LearningResource } from '@/db/entities/learning-resource.entity';
import { ResourceView } from '@/db/entities/resource-view.entity';
import {
  checkDatasetRows,
  describeStudentRow,
  emptyLoad,
  enrollmentsFor,
  keyOf,
  notInAudience,
  referenceMissing,
  type StudentRow,
  upsertByKey,
} from '../context';
import { parseWith, take, type DatasetPart } from '../part';
import { parseInstant, parseKey, parseSectionCode, parseStudentId } from '../values';

export interface ResourceViewDatasetRow extends StudentRow {
  resourceKey: string;
  firstViewedAt: string;
}

/** `mo-tai-lieu.csv` — lượt mở ĐẦU TIÊN 1 tài liệu của 1 em (số lần mở cả kỳ không lưu). */
export const resourceViewPart: DatasetPart<ResourceViewDatasetRow> = {
  key: 'mo-tai-lieu',
  label: 'Mở tài liệu',
  requiredColumns: ['ma_lop_hoc_phan', 'mssv', 'ma_tai_lieu', 'mo_lan_dau'],
  optionalColumns: [],

  parseRow: (r) =>
    parseWith(() => ({
      sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
      studentId: take(parseStudentId(r.mssv)),
      resourceKey: take(parseKey(r.ma_tai_lieu, 'Mã tài liệu', 150)),
      firstViewedAt: take(parseInstant(r.mo_lan_dau ?? '')),
    })),

  uniqueKeys: (row) => [keyOf(row.sectionCode, row.studentId, row.resourceKey)],

  checkReferences: (rows, em, _batch, ctx) =>
    checkDatasetRows(
      rows,
      em,
      ctx,
      (r) => [r.studentId],
      (row) => {
        const resource = ctx.resources.get(keyOf(row.sectionCode, row.resourceKey));
        if (!resource) return referenceMissing('Tài liệu', row.resourceKey, 'tai-lieu.csv');
        return ctx.inAudience(row.sectionCode, resource.audience, row.studentId)
          ? null
          : notInAudience(row.studentId, `tài liệu ${row.resourceKey}`);
      },
    ),

  describe: describeStudentRow,

  async load(rows, em, batch, ctx) {
    const enrollmentOf = await enrollmentsFor(em, batch, ctx, rows);
    const resources = await em.find(LearningResource, {
      select: { id: true, sectionCode: true, resourceKey: true },
      where: {
        termId: batch.termId ?? '',
        sectionCode: In([...new Set(rows.map((r) => r.sectionCode))]),
      },
    });
    const resourceId = new Map(resources.map((r) => [keyOf(r.sectionCode, r.resourceKey), r.id]));
    const items = rows.map((r) => {
      const values = {
        enrollmentId: enrollmentOf(r.sectionCode, r.studentId),
        resourceId: resourceId.get(keyOf(r.sectionCode, r.resourceKey)) ?? '',
        firstViewedAt: new Date(r.firstViewedAt),
      };
      return { key: keyOf(values.enrollmentId, values.resourceId), values };
    });
    const existing = await em.find(ResourceView, {
      where: { resourceId: In([...new Set(items.map((i) => i.values.resourceId))]) },
    });
    const result = emptyLoad();
    await upsertByKey(
      em,
      ResourceView,
      'resource_views',
      items,
      existing,
      (e) => keyOf(e.enrollmentId, e.resourceId),
      batch,
      result,
    );
    return result;
  },
};
