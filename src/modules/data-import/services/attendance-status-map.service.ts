import { In } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { AttendanceStatusMap } from '@/db/entities/attendance-status-map.entity';
import { ImportBatch } from '@/db/entities/import-batch.entity';
import { type AttendanceMark, ImportBatchStatus } from '@/db/enums';
import { writeAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { keyOf } from '../types/dataset/context';
import { rememberSymbols } from './attendance-symbol.service';
import { readSummary } from './import-summary';

type Mark = 'P' | 'L' | 'E' | 'A';

/** 1 ký hiệu điểm danh của lô: hệ thống gợi ý + trạng thái đã xác nhận (nếu có). */
export interface StatusMapItemDto {
  sectionCode: string;
  acronym: string;
  description: string | null;
  /** Trạng thái file ghi hoặc hệ thống đoán; null = không đoán được, Admin phải chọn. */
  suggested: Mark | null;
  confirmedMark: Mark | null;
  confirmedAt: string | null;
  confirmedBy: string | null;
}

export interface StatusMapEntry {
  sectionCode: string;
  acronym: string;
  mark: Mark;
}

/** Ký hiệu điểm danh trong lô bộ dữ liệu chuẩn, kèm ghép đã xác nhận của từng lớp học phần. */
export async function listBatchStatusMaps(
  batch: Pick<ImportBatch, 'termId' | 'summary'>,
): Promise<StatusMapItemDto[]> {
  const maps = readSummary(batch.summary).dataset?.statusMaps ?? [];
  if (maps.length === 0 || !batch.termId) return [];
  const dataSource = await getDataSource();
  const confirmed = await dataSource.getRepository(AttendanceStatusMap).find({
    where: {
      termId: batch.termId,
      sectionCode: In([...new Set(maps.map((m) => m.sectionCode))]),
    },
  });
  const byKey = new Map(confirmed.map((c) => [keyOf(c.sectionCode, c.acronym), c]));
  return maps.map((m) => {
    const done = byKey.get(keyOf(m.sectionCode, m.acronym));
    return {
      sectionCode: m.sectionCode,
      acronym: m.acronym,
      description: m.description,
      suggested: m.suggested,
      confirmedMark: done ? (done.mark as Mark) : null,
      confirmedAt: done ? done.confirmedAt.toISOString() : null,
      confirmedBy: done?.confirmedBy ?? null,
    };
  });
}

/**
 * Admin xác nhận ký hiệu điểm danh của 1 lô đang chờ xác nhận (docs/rules/10 `AttendanceStatusMap`).
 * Chỉ ký hiệu có trong lô và CHƯA xác nhận — đã xác nhận thì giữ (điểm danh đã nạp lưu trạng thái
 * theo ghép cũ; đổi ghép phải hoàn tác các lô liên quan). Ghi nhớ vào bảng ký hiệu chung của trường để
 * lớp khác không phải hỏi lại (Phase 18b). Ghi Audit Log.
 */
export async function confirmStatusMaps(
  batchId: string,
  entries: readonly StatusMapEntry[],
  actorId: string,
): Promise<{ confirmed: number }> {
  const dataSource = await getDataSource();
  return dataSource.transaction(async (em) => {
    const batch = await em.findOne(ImportBatch, {
      where: { id: batchId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!batch) throw new AppError('BATCH_NOT_FOUND', 'Không tìm thấy đợt nhập.');
    const summary = readSummary(batch.summary);
    if (batch.status !== ImportBatchStatus.STAGED || summary.confirmedAt || !batch.termId) {
      throw new AppError('INVALID_STATUS', 'Đợt nhập không còn ở trạng thái chờ xác nhận.');
    }
    const inBatch = new Map(
      (summary.dataset?.statusMaps ?? []).map((m) => [keyOf(m.sectionCode, m.acronym), m]),
    );
    const existing = await em.find(AttendanceStatusMap, {
      select: { sectionCode: true, acronym: true },
      where: { termId: batch.termId },
    });
    const done = new Set(existing.map((e) => keyOf(e.sectionCode, e.acronym)));
    const now = new Date();
    const rows = entries.flatMap((entry) => {
      const key = keyOf(entry.sectionCode, entry.acronym);
      const source = inBatch.get(key);
      if (!source) {
        throw new AppError(
          'INVALID_INPUT',
          `Ký hiệu ${entry.acronym} (${entry.sectionCode}) không có trong đợt nhập này.`,
        );
      }
      if (done.has(key)) return [];
      done.add(key);
      return [
        {
          termId: batch.termId!,
          sectionCode: entry.sectionCode,
          acronym: entry.acronym,
          description: source.description,
          mark: entry.mark as AttendanceMark,
          guessed: source.suggested === entry.mark,
          confirmedBy: actorId,
          confirmedAt: now,
        },
      ];
    });
    if (rows.length === 0) return { confirmed: 0 };
    await em.insert(AttendanceStatusMap, rows);
    await rememberSymbols(em, batch.termId, rows, actorId);
    await writeAuditLog(
      {
        actorId,
        action: 'ATTENDANCE_STATUS_MAP_CONFIRMED',
        targetType: 'ImportBatch',
        targetId: batchId,
        detail: {
          termId: batch.termId,
          maps: rows.map((r) => `${r.sectionCode}:${r.acronym}=${r.mark}`).slice(0, 50),
        },
      },
      em,
    );
    return { confirmed: rows.length };
  });
}
