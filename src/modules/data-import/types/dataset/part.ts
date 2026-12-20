import { type EntityManager } from 'typeorm';
import { type ImportBatch } from '@/db/entities/import-batch.entity';
import { type ImportErrorReason } from '@/db/enums';
import { type Parsed } from '../../parsing/values';
import {
  type CardInput,
  type LoadResult,
  type ParsedRow,
  type ParseOptions,
  type RowError,
} from '../definition';
import { type DatasetContext, type SectionRow, type Warn } from './context';

/**
 * 1 loại file trong bộ dữ liệu chuẩn (docs/rules/12). Giống `ImportTypeDefinition` nhưng đối chiếu /
 * ghi có ngữ cảnh của lượt đọc (`DatasetContext`) để tham chiếu file trước trong cùng lô.
 */
export interface DatasetPart<T extends SectionRow> {
  /** Tên file chuẩn không đuôi, VD `buoi-hoc`. */
  key: string;
  label: string;
  requiredColumns: readonly string[];
  optionalColumns: readonly string[];
  parseRow(record: Readonly<Record<string, string>>, options: ParseOptions): ParsedRow<T>;
  /** Khóa chống trùng trong cả lô (đã gồm lớp học phần). */
  uniqueKeys(row: T): string[];
  consistency?(row: T): { key: string; value: string; message: string };
  checkReferences(
    rows: readonly T[],
    em: EntityManager,
    batch: ImportBatch,
    ctx: DatasetContext,
    warn: Warn,
  ): Promise<Map<number, RowError>>;
  /** Ghi nhận dòng hợp lệ vào ngữ cảnh cho file sau. */
  accept?(row: T, ctx: DatasetContext): void;
  describe?(row: T, ctx: DatasetContext): CardInput | null;
  load(
    rows: readonly T[],
    em: EntityManager,
    batch: ImportBatch,
    ctx: DatasetContext,
  ): Promise<LoadResult>;
}

/** Lỗi 1 dòng khi chuẩn hóa — bắt trong `parseWith`. */
class RowFailure extends Error {
  constructor(
    readonly reason: ImportErrorReason,
    readonly detail: string,
  ) {
    super(detail);
  }
}

/** Lấy giá trị đã đọc, sai thì dừng dòng với `INVALID_FORMAT`. */
export function take<T>(parsed: Parsed<T>): T {
  if (!parsed.ok) throw new RowFailure('INVALID_FORMAT', parsed.message);
  return parsed.value;
}

/** Dừng dòng với lý do cụ thể. */
export function reject(reason: ImportErrorReason, detail: string): never {
  throw new RowFailure(reason, detail);
}

/** Chạy hàm chuẩn hóa 1 dòng, đổi `RowFailure` thành dòng lỗi. */
export function parseWith<T>(build: () => T): ParsedRow<T> {
  try {
    return { ok: true, value: build() };
  } catch (error) {
    if (error instanceof RowFailure)
      return { ok: false, reason: error.reason, detail: error.detail };
    throw error;
  }
}

/** Ngày giờ ISO → Date (null giữ null). */
export const toDate = (iso: string | null): Date | null => (iso ? new Date(iso) : null);
