import { type EntityManager } from 'typeorm';
import { type ImportBatch, type ImportDatasetSummary } from '@/db/entities/import-batch.entity';
import { type ImportDataType, type ImportErrorReason } from '@/db/enums';

/** Lỗi 1 dòng — `detail` là diễn giải tiếng Việt cụ thể cho người nhập. */
export interface RowError {
  reason: ImportErrorReason;
  detail: string;
}

/** Cảnh báo không chặn nạp (VD điểm chữ lệch điểm tổng kết) — ghi vào `ImportBatch.warnings`. */
export interface RowWarning {
  code: string;
  message: string;
}

export type ParsedRow<T> =
  { ok: true; value: T; warnings?: RowWarning[] } | ({ ok: false } & RowError);

export interface ParseOptions {
  decimalComma: boolean;
}

export interface LoadResult {
  inserted: number;
  updated: number;
  unchanged: number;
  /** Khóa nghiệp vụ các bản ghi lô này TẠO MỚI — dùng cho hoàn tác lô. */
  createdKeys: string[];
}

/** Đóng góp của 1 dòng hợp lệ vào thẻ nhận diện học phần ở màn xem trước (docs/rules/12). */
export interface CardInput {
  courseId: string;
  courseName: string | null;
  derivedCode: boolean;
  sectionCode: string;
  studentId: string;
  totalPeriods?: number;
  /** `YYYY-MM-DD`. */
  snapshotDate?: string;
  activity?: { key: string; name: string; dueAt: string | null };
  credits?: number;
  publishedDate?: string | null;
}

/**
 * Định nghĩa 1 loại nhập (docs/rules/12). Mỗi loại 1 file, đăng ký vào registry — khung nhập
 * (đọc file, chia lô 500 dòng, ghi lỗi, trạng thái lô) dùng chung, không if/else theo loại.
 */
export interface ImportTypeDefinition<T> {
  dataType: ImportDataType;
  /** Tên hiển thị cho người dùng. */
  label: string;
  requiresTerm: boolean;
  requiredColumns: readonly string[];
  optionalColumns: readonly string[];
  /** Đường dẫn file mẫu trong `public/`. */
  templatePath: string;
  /** Chuẩn hóa + kiểm tra định dạng 1 dòng (thuần, không DB). */
  parseRow(record: Readonly<Record<string, string>>, options: ParseOptions): ParsedRow<T>;
  /** Khóa chống trùng trong CÙNG file (VD mssv, email). */
  uniqueKeys(row: T): string[];
  /**
   * Đối chiếu dữ liệu nền theo lô dòng; trả lỗi theo vị trí trong mảng. Cảnh báo không chặn
   * (VD họ tên lệch) báo qua `warn`.
   */
  checkReferences(
    rows: readonly T[],
    em: EntityManager,
    batch: ImportBatch,
    warn: (index: number, warning: RowWarning) => void,
  ): Promise<Map<number, RowError>>;
  /**
   * Giá trị phải giống nhau giữa các dòng cùng `key` trong CẢ file (VD hạn nộp của 1 bài);
   * dòng lệch dòng đầu → lỗi `INVALID_FORMAT` với `message`.
   */
  consistency?(row: T): { key: string; value: string; message: string };
  /** Thông tin cho thẻ nhận diện học phần (chỉ loại học tập). */
  describe?(row: T): CardInput | null;
  /**
   * Ghi nhận 1 dòng ĐÃ qua đối chiếu (bộ dữ liệu chuẩn: file sau trong cùng lô tham chiếu tới, VD
   * điểm danh → buổi học). Gọi theo thứ tự dòng, trước `load`.
   */
  accept?(row: T): void;
  /** Ghi các dòng hợp lệ (upsert theo khóa nghiệp vụ) trong transaction `em`. */
  load(rows: readonly T[], em: EntityManager, batch: ImportBatch): Promise<LoadResult>;
  /**
   * Hoàn tác lô (docs/rules/12): xóa đúng các bản ghi lô đã tạo.
   * Trả lý do không hoàn tác được (VD sinh viên đã đăng nhập), hoặc null nếu đã xóa xong.
   */
  rollback(
    createdKeys: readonly string[],
    em: EntityManager,
    batch: ImportBatch,
  ): Promise<string | null>;
}

/** Phần chung mọi loại nhập — đủ cho giao diện chọn loại, hoàn tác, đánh giá sau nạp. */
export interface ImportTypeInfo {
  dataType: ImportDataType;
  label: string;
  requiresTerm: boolean;
  /** File mẫu (`.csv`, có bản `.xlsx` cùng tên) hoặc gói mẫu `.zip`. */
  templatePath: string;
}

/** 1 file của lô và định nghĩa dùng để đọc nó, theo thứ tự đọc. */
export interface PlannedFile {
  fileOrder: number;
  def: ImportTypeDefinition<unknown>;
}

/** Kế hoạch 1 lượt đọc lô bộ dữ liệu chuẩn: thứ tự file + tóm tắt sau lượt đọc. */
export interface DatasetPassPlan {
  files: PlannedFile[];
  /** Tóm tắt cho màn xem trước (số dòng theo lớp học phần, ký hiệu điểm danh cần xác nhận). */
  summarize(em: EntityManager): Promise<DatasetSummary>;
}

/** Tóm tắt lô bộ dữ liệu chuẩn — lưu trong `ImportBatch.summary.dataset`. */
export type DatasetSummary = ImportDatasetSummary;

/**
 * Loại nhập gồm nhiều loại file trong 1 lô (bộ dữ liệu chuẩn bản 3 — docs/rules/12): nhận diện
 * từng file theo tên, đọc theo thứ tự phụ thuộc, các file dùng chung 1 ngữ cảnh của lượt đọc.
 */
export interface DatasetImportDefinition extends ImportTypeInfo {
  kind: 'dataset';
  /** Lập kế hoạch đọc — tên file không nhận ra / thiếu file bắt buộc → `FileRejectedError`. */
  plan(
    files: readonly { fileOrder: number; fileName: string }[],
    options: { load: boolean },
  ): DatasetPassPlan;
  /** Lý do chưa cho Admin xác nhận lô (VD ký hiệu điểm danh chưa xác nhận), hoặc null. */
  confirmBlocker(batch: ImportBatch, em: EntityManager): Promise<string | null>;
  rollback(
    createdKeys: readonly string[],
    em: EntityManager,
    batch: ImportBatch,
  ): Promise<string | null>;
}

export type AnyImportDefinition = ImportTypeDefinition<unknown> | DatasetImportDefinition;

export function isDatasetDefinition(def: AnyImportDefinition): def is DatasetImportDefinition {
  return 'kind' in def && def.kind === 'dataset';
}
