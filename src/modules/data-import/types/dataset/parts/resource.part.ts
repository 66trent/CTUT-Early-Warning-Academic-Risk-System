import { In } from 'typeorm';
import { LearningResource } from '@/db/entities/learning-resource.entity';
import { type LearningResourceType } from '@/db/enums';
import { checkDatasetRows, emptyLoad, keyOf, type SectionRow, upsertByKey } from '../context';
import { parseWith, reject, take, type DatasetPart } from '../part';
import {
  type Audience,
  parseAudience,
  parseInstant,
  parseKey,
  parseResourceType,
  parseSectionCode,
  parseText,
} from '../values';
import { audienceError, loadAudiences } from './audience';

export interface ResourceDatasetRow extends SectionRow {
  resourceKey: string;
  resourceType: LearningResourceType;
  name: string;
  postedAt: string;
  audience: Audience | null;
  sourceRef: string | null;
}

/** `tai-lieu.csv` — tài liệu hiện cho sinh viên (tài liệu ẩn không ghi) + áp dụng cho ai. */
export const resourcePart: DatasetPart<ResourceDatasetRow> = {
  key: 'tai-lieu',
  label: 'Tài liệu',
  requiredColumns: ['ma_lop_hoc_phan', 'ma_tai_lieu', 'loai', 'ten', 'dang_luc'],
  optionalColumns: ['ap_dung', 'ma_nguon'],

  parseRow: (r) =>
    parseWith(() => {
      const name = take(parseText(r.ten, 'Tên tài liệu', 255));
      if (!name) reject('INVALID_FORMAT', 'Tên tài liệu không được để trống.');
      const ref = (r.ma_nguon ?? '').trim();
      return {
        sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
        resourceKey: take(parseKey(r.ma_tai_lieu, 'Mã tài liệu', 150)),
        resourceType: take(parseResourceType(r.loai)),
        name,
        postedAt: take(parseInstant(r.dang_luc ?? '')),
        audience: take(parseAudience(r.ap_dung)),
        sourceRef: ref ? take(parseKey(ref, 'Mã nguồn', 50)) : null,
      };
    }),

  uniqueKeys: (row) => [keyOf(row.sectionCode, row.resourceKey)],

  checkReferences: (rows, em, _batch, ctx) =>
    checkDatasetRows(
      rows,
      em,
      ctx,
      (r) => r.audience?.students ?? [],
      (row) => audienceError(row.sectionCode, row.audience, ctx),
    ),

  accept(row, ctx) {
    ctx.resources.set(keyOf(row.sectionCode, row.resourceKey), { audience: row.audience });
  },

  async load(rows, em, batch, ctx) {
    const termId = batch.termId ?? '';
    const existing = await em.find(LearningResource, {
      where: { termId, sectionCode: In([...new Set(rows.map((r) => r.sectionCode))]) },
    });
    const result = emptyLoad();
    const ids = await upsertByKey(
      em,
      LearningResource,
      'learning_resources',
      rows.map((r) => ({
        key: keyOf(r.sectionCode, r.resourceKey),
        values: {
          termId,
          courseId: ctx.sections.get(r.sectionCode)?.courseId ?? '',
          sectionCode: r.sectionCode,
          resourceKey: r.resourceKey,
          resourceType: r.resourceType,
          name: r.name,
          postedAt: new Date(r.postedAt),
          restricted: r.audience !== null,
          sourceRef: r.sourceRef,
        },
      })),
      existing,
      (e) => keyOf(e.sectionCode, e.resourceKey),
      batch,
      result,
    );
    await loadAudiences(
      em,
      batch,
      ctx,
      'resourceId',
      rows.map((r) => ({
        sectionCode: r.sectionCode,
        audience: r.audience,
        targetId: ids.get(keyOf(r.sectionCode, r.resourceKey)) ?? '',
      })),
      result,
    );
    return result;
  },
};
