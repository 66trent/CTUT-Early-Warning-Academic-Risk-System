/**
 * Bảng ký hiệu điểm danh CHUNG của trường (Phase 18b — docs/rules/10 `AttendanceSymbol`): Admin xác nhận
 * 1 ký hiệu 1 lần, lớp nào dùng cùng ký hiệu + cùng mô tả được ghép theo. Ghép riêng của lớp luôn thắng.
 */
import { type EntityManager, In } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { AttendanceStatusMap } from '@/db/entities/attendance-status-map.entity';
import { AttendanceSymbol } from '@/db/entities/attendance-symbol.entity';
import { type ImportBatch } from '@/db/entities/import-batch.entity';
import { Term } from '@/db/entities/term.entity';
import { type AttendanceMark } from '@/db/enums';
import { unconfirmedAcronyms } from '../types/dataset/dataset.import';

/** Mô tả chuẩn hóa: chữ thường, gộp khoảng trắng — cùng cách với migration Phase18bMoodleFlow. */
export const symbolDescriptionKey = (description: string | null): string =>
  (description ?? '').trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 100);

/** Khóa của 1 ký hiệu chung ("P" = "Present" khác "P" = "Có phép"). */
export const symbolKey = (acronym: string, description: string | null): string =>
  JSON.stringify([acronym, symbolDescriptionKey(description)]);

async function isReplayTerm(em: EntityManager, termId: string): Promise<boolean> {
  return em.existsBy(Term, { termId, isReplay: true });
}

/**
 * Ghi sẵn ghép ký hiệu cho các lớp trong đợt nhập từ bảng chung. Trả số ký hiệu vừa ghép. Học kỳ chạy
 * lại không dùng bảng chung (lệnh có cờ `--ky-hieu` riêng).
 */
export async function applySchoolSymbols(batch: ImportBatch, em?: EntityManager): Promise<number> {
  const manager = em ?? (await getDataSource()).manager;
  if (!batch.termId || (await isReplayTerm(manager, batch.termId))) return 0;
  const pending = await unconfirmedAcronyms(manager, batch);
  if (pending.length === 0) return 0;
  const symbols = await manager.find(AttendanceSymbol, {
    where: { acronym: In([...new Set(pending.map((p) => p.acronym))]) },
  });
  const known = new Map(symbols.map((s) => [symbolKey(s.acronym, s.description), s]));
  const now = new Date();
  const rows = pending.flatMap((p) => {
    const symbol = known.get(symbolKey(p.acronym, p.description));
    if (!symbol) return [];
    return [
      {
        termId: batch.termId!,
        sectionCode: p.sectionCode,
        acronym: p.acronym,
        description: p.description,
        mark: symbol.mark,
        guessed: false,
        confirmedBy: symbol.confirmedBy,
        confirmedAt: now,
      },
    ];
  });
  if (rows.length === 0) return 0;
  await manager
    .createQueryBuilder()
    .insert()
    .into(AttendanceStatusMap)
    .values(rows)
    .orIgnore()
    .execute();
  return rows.length;
}

export interface ConfirmedSymbol {
  acronym: string;
  description: string | null;
  mark: AttendanceMark;
}

/** Ghi nhớ ký hiệu Admin vừa xác nhận vào bảng chung (đã có → giữ nguyên). */
export async function rememberSymbols(
  em: EntityManager,
  termId: string,
  symbols: readonly ConfirmedSymbol[],
  actorId: string,
): Promise<void> {
  if (symbols.length === 0 || (await isReplayTerm(em, termId))) return;
  const unique = new Map<string, ConfirmedSymbol>();
  const conflict = new Set<string>();
  for (const s of symbols) {
    const key = symbolKey(s.acronym, s.description);
    const seen = unique.get(key);
    // Cùng 1 lần mà 2 lớp ghép khác nhau → không có nghĩa chung, để hỏi theo từng lớp.
    if (seen && seen.mark !== s.mark) conflict.add(key);
    unique.set(key, s);
  }
  const rows = [...unique].flatMap(([key, s]) =>
    conflict.has(key)
      ? []
      : [
          {
            acronym: s.acronym,
            descriptionKey: symbolDescriptionKey(s.description),
            description: s.description,
            mark: s.mark,
            confirmedBy: actorId,
            confirmedAt: new Date(),
          },
        ],
  );
  if (rows.length === 0) return;
  await em.createQueryBuilder().insert().into(AttendanceSymbol).values(rows).orIgnore().execute();
}
