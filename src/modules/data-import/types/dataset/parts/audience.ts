import { type EntityManager, In } from 'typeorm';
import { ContentAudience } from '@/db/entities/content-audience.entity';
import { type ImportBatch } from '@/db/entities/import-batch.entity';
import { SectionGroup } from '@/db/entities/section-group.entity';
import { type LoadResult, type RowError } from '../../definition';
import {
  type DatasetContext,
  enrollmentsFor,
  keyOf,
  referenceMissing,
  upsertByKey,
} from '../context';
import { type Audience } from '../values';

/** Nhóm trong danh sách áp dụng phải có trong `nhom.csv` của lô. */
export function audienceError(
  sectionCode: string,
  audience: Audience | null,
  ctx: DatasetContext,
): RowError | null {
  const missing = audience?.groups.find((g) => !ctx.groups.has(keyOf(sectionCode, g)));
  return missing ? referenceMissing('Nhóm', missing, 'nhom.csv') : null;
}

/** Bài hoặc tài liệu có giới hạn đối tượng (`ap_dung`) — 1 dòng `ContentAudience` / nhóm / em. */
export interface AudienceTarget {
  sectionCode: string;
  audience: Audience | null;
  /** id bài (`activityId`) hoặc tài liệu (`resourceId`). */
  targetId: string;
}

/**
 * Ghi đối tượng áp dụng (docs/rules/10 `ContentAudience`): thêm dòng còn thiếu, không xóa (như
 * mọi bảng nguồn — nạp lại chỉ thêm / cập nhật).
 */
export async function loadAudiences(
  em: EntityManager,
  batch: ImportBatch,
  ctx: DatasetContext,
  kind: 'activityId' | 'resourceId',
  targets: readonly AudienceTarget[],
  result: LoadResult,
): Promise<void> {
  const restricted = targets.filter((t) => t.audience);
  if (restricted.length === 0) return;
  const groups = await em.find(SectionGroup, {
    select: { id: true, sectionCode: true, groupKey: true },
    where: {
      termId: batch.termId ?? '',
      sectionCode: In([...new Set(restricted.map((t) => t.sectionCode))]),
    },
  });
  const groupId = new Map(groups.map((g) => [keyOf(g.sectionCode, g.groupKey), g.id]));
  const enrollmentOf = await enrollmentsFor(
    em,
    batch,
    ctx,
    restricted.flatMap((t) =>
      (t.audience?.students ?? []).map((studentId) => ({ sectionCode: t.sectionCode, studentId })),
    ),
  );
  const items = restricted.flatMap((t) => [
    ...(t.audience?.groups ?? []).map((g) => {
      const id = groupId.get(keyOf(t.sectionCode, g)) ?? '';
      return { key: keyOf(t.targetId, 'g', id), values: { [kind]: t.targetId, groupId: id } };
    }),
    ...(t.audience?.students ?? []).map((s) => {
      const id = enrollmentOf(t.sectionCode, s);
      return { key: keyOf(t.targetId, 'e', id), values: { [kind]: t.targetId, enrollmentId: id } };
    }),
  ]);
  const existing = await em.find(ContentAudience, {
    where: { [kind]: In(restricted.map((t) => t.targetId)) },
  });
  await upsertByKey(
    em,
    ContentAudience,
    'content_audiences',
    items,
    existing,
    (e) => keyOf(e[kind] ?? '', e.groupId ? 'g' : 'e', e.groupId ?? e.enrollmentId ?? ''),
    batch,
    result,
  );
}
