import { type EntityManager, In } from 'typeorm';
import { type ImportBatch } from '@/db/entities/import-batch.entity';
import { LmsActivity } from '@/db/entities/lms-activity.entity';
import { LmsActivityType } from '@/db/enums';
import { type RowError } from '../../definition';
import {
  type DatasetActivity,
  type DatasetContext,
  keyOf,
  notInAudience,
  referenceMissing,
  type StudentRow,
} from '../context';

/** Dòng tham chiếu 1 bài của `bai.csv` trong cùng lô. */
export interface ActivityRefRow extends StudentRow {
  activityKey: string;
}

/**
 * Bài phải có trong `bai.csv` của lô, đúng loại (nếu yêu cầu) và em thuộc đối tượng áp dụng.
 * Trả bài (để kiểm tiếp) hoặc lỗi.
 */
export function checkActivityRef(
  row: ActivityRefRow,
  ctx: DatasetContext,
  type?: LmsActivityType,
): { activity: DatasetActivity } | { error: RowError } {
  const activity = ctx.activities.get(keyOf(row.sectionCode, row.activityKey));
  if (!activity) return { error: referenceMissing('Bài', row.activityKey, 'bai.csv') };
  if (type && activity.type !== type) {
    return {
      error: {
        reason: 'INVALID_FORMAT',
        detail: `Bài "${row.activityKey}" là ${activity.type === LmsActivityType.QUIZ ? 'trắc nghiệm' : 'nộp bài'}, không đúng loại của file này.`,
      },
    };
  }
  if (!ctx.inAudience(row.sectionCode, activity.audience, row.studentId)) {
    return { error: notInAudience(row.studentId, `bài ${row.activityKey}`) };
  }
  return { activity };
}

/** id `LmsActivity` theo (lớp, mã bài) — loại lấy theo `bai.csv` của lô. */
export async function activityIdsFor(
  em: EntityManager,
  batch: ImportBatch,
  ctx: DatasetContext,
  rows: readonly { sectionCode: string; activityKey: string }[],
): Promise<(sectionCode: string, activityKey: string) => string> {
  const activities = await em.find(LmsActivity, {
    select: { id: true, sectionCode: true, activityType: true, activityKey: true },
    where: {
      termId: batch.termId ?? '',
      sectionCode: In([...new Set(rows.map((r) => r.sectionCode))]),
      activityKey: In([...new Set(rows.map((r) => r.activityKey))]),
    },
  });
  const ids = new Map(
    activities.map((a) => [keyOf(a.sectionCode, a.activityType, a.activityKey), a.id]),
  );
  return (sectionCode, activityKey) => {
    const type = ctx.activities.get(keyOf(sectionCode, activityKey))?.type ?? '';
    const id = ids.get(keyOf(sectionCode, type, activityKey));
    if (!id) throw new Error(`Thiếu bài ${sectionCode} ${activityKey}`);
    return id;
  };
}
