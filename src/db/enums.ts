/**
 * Nguồn DUY NHẤT cho mọi enum dùng chung (docs/rules/00, 01, 09–12).
 *
 * - Enum ỔN ĐỊNH: `enum` TypeScript → cột `type: 'enum'` trong PostgreSQL.
 * - Danh sách HAY MỞ RỘNG (ImportDataType, ImportErrorReason, AuditAction): mảng `as const`
 *   + union type, lưu `varchar` và kiểm tra bằng Zod — tránh `ALTER TYPE ... ADD VALUE`.
 */

// ── Danh tính (09) ────────────────────────────────────────────────
export enum UserRole {
  STUDENT = 'STUDENT',
  ADVISOR = 'ADVISOR',
  ADMIN = 'ADMIN',
}

export enum UserAccountStatus {
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  ACTIVE = 'ACTIVE',
  REJECTED = 'REJECTED',
  SUSPENDED = 'SUSPENDED',
}

export enum OfficialAcademicStatus {
  ACTIVE = 'ACTIVE',
  RESERVED = 'RESERVED',
  SUSPENDED = 'SUSPENDED',
  GRADUATED = 'GRADUATED',
  DISMISSED = 'DISMISSED',
}

export enum EnrollmentStatus {
  REGISTERED = 'REGISTERED',
  WITHDRAWN = 'WITHDRAWN',
  COMPLETED = 'COMPLETED',
}

export enum AttemptOutcome {
  PENDING = 'PENDING',
  PASSED = 'PASSED',
  FAILED = 'FAILED',
}

// ── Dữ liệu nguồn (10) ────────────────────────────────────────────
export enum QuizAttemptStatus {
  SUBMITTED = 'SUBMITTED',
  IN_PROGRESS = 'IN_PROGRESS',
  ABANDONED = 'ABANDONED',
}

/** Loại bài trên LMS (docs/rules/10): trắc nghiệm / bài thực hành nộp file. */
export enum LmsActivityType {
  QUIZ = 'QUIZ',
  ASSIGNMENT = 'ASSIGNMENT',
}

/** Trạng thái nộp 1 bài thực hành theo file (docs/rules/10). */
export enum SubmissionStatus {
  ON_TIME = 'ON_TIME',
  LATE = 'LATE',
  NOT_SUBMITTED = 'NOT_SUBMITTED',
}

/**
 * Trạng thái điểm danh 1 buổi (docs/rules/00, 10): `P` có mặt · `L` đi trễ · `E` vắng có
 * phép · `A` vắng không phép. Ký hiệu gốc của từng khóa ghép về 4 giá trị qua `AttendanceStatusMap`.
 */
export enum AttendanceMark {
  P = 'P',
  L = 'L',
  E = 'E',
  A = 'A',
}

/** Loại tài liệu trên khóa (docs/rules/10), lưu varchar. */
export const LEARNING_RESOURCE_TYPES = ['FILE', 'URL', 'PAGE', 'FOLDER', 'BOOK', 'OTHER'] as const;
export type LearningResourceType = (typeof LEARNING_RESOURCE_TYPES)[number];

/** Nguồn của bộ dữ liệu chuẩn (docs/rules/12): 4 file giảng viên / đồng bộ Moodle (demo). */
export const DATASET_SOURCES = ['TEACHER_FILES', 'MOODLE_WS'] as const;
export type DatasetSource = (typeof DATASET_SOURCES)[number];

/** Nguồn điểm 1 bài (docs/rules/10): sổ điểm giảng viên xuất / đồng bộ Moodle. */
export const LMS_GRADE_SOURCES = ['GRADEBOOK', 'MOODLE_WS'] as const;
export type LmsGradeSource = (typeof LMS_GRADE_SOURCES)[number];

// ── Trạng thái dữ liệu 2 tầng (00) ────────────────────────────────
/** Tầng 1 — trạng thái của TỪNG nhóm chỉ số đầu vào. */
export enum DataStatus {
  AVAILABLE = 'AVAILABLE',
  MISSING = 'MISSING',
  NOT_APPLICABLE = 'NOT_APPLICABLE',
  STALE = 'STALE',
  INVALID = 'INVALID',
}

/** Tầng 2 — mức tổng hợp của RiskScore 1 sinh viên. */
export enum DataCompletenessLevel {
  FULL = 'FULL',
  PARTIAL = 'PARTIAL',
  INSUFFICIENT = 'INSUFFICIENT',
}

// ── Rule engine & cảnh báo (11) ──────────────────────────────────
export enum Severity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

/** Thứ tự tăng dần — dùng để lấy max(), không so sánh chuỗi. */
export const SEVERITY_ORDER: readonly Severity[] = [
  Severity.LOW,
  Severity.MEDIUM,
  Severity.HIGH,
  Severity.CRITICAL,
];

export enum RuleGroup {
  ATTENDANCE = 'ATTENDANCE',
  /** Ngừng dùng từ Phase 18 (không còn dữ liệu học lực) — giữ giá trị cho luật đã lưu trữ. */
  ACADEMIC = 'ACADEMIC',
  LMS = 'LMS',
  COMBINED = 'COMBINED',
  EXCEPTION = 'EXCEPTION',
  /** Nhóm truy cập (nhật ký khóa — `ENG-*`, docs/rules/08). */
  ENGAGEMENT = 'ENGAGEMENT',
  /** Chỉ `Rule` cấu hình chung `RISK-SCORE` (trọng số + tham số dữ liệu) — không phải luật cảnh báo. */
  RISK_SCORE = 'RISK_SCORE',
}

/** Phạm vi luật (docs/rules/08) — lưu varchar(30). */
export const RULE_SCOPES = ['PER_COURSE', 'PER_STUDENT'] as const;
export type RuleScope = (typeof RULE_SCOPES)[number];

export enum RuleStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export enum AlertStatus {
  OPEN = 'OPEN',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  DISMISSED = 'DISMISSED',
  INVALIDATED = 'INVALIDATED',
  REOPENED = 'REOPENED',
}

export enum InterventionType {
  EMAIL = 'EMAIL',
  PHONE_CALL = 'PHONE_CALL',
  IN_PERSON_MEETING = 'IN_PERSON_MEETING',
  OTHER = 'OTHER',
}

export enum ConfidentialityLevel {
  NORMAL = 'NORMAL',
  SENSITIVE = 'SENSITIVE',
}

export enum NotificationChannel {
  EMAIL = 'EMAIL',
  IN_APP = 'IN_APP',
}

export enum NotificationStatus {
  QUEUED = 'QUEUED',
  SENT = 'SENT',
  FAILED = 'FAILED',
}

export enum EvaluationTrigger {
  AUTO_AFTER_IMPORT = 'AUTO_AFTER_IMPORT',
  MANUAL = 'MANUAL',
  /** Lịch chạy mỗi đêm cho học kỳ hiện tại (docs/rules/05). */
  SCHEDULED = 'SCHEDULED',
  /** Lần chạy cuối khi chốt học kỳ — xong thì đặt `Term.closedAt` (docs/rules/08). */
  TERM_CLOSING = 'TERM_CLOSING',
  /** Lệnh chạy lại theo tuần trên học kỳ `isReplay` (Phase 16, docs/rules/11) — asOf = hết tuần k. */
  REPLAY_WEEK = 'REPLAY_WEEK',
}

export enum EvaluationRunStatus {
  QUEUED = 'QUEUED',
  RUNNING = 'RUNNING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

// ── Nhập dữ liệu (12) ─────────────────────────────────────────────
/** Tên `ImportSource` (không phải `DataSource`) để tránh trùng class của TypeORM. */
export enum ImportSource {
  FILE = 'FILE',
  /** Đồng bộ chỉ đọc từ Moodle (Phase 10 — docs/tich-hop-moodle.md): file CSV do hệ thống sinh. */
  MOODLE = 'MOODLE',
}

// ── Đồng bộ Moodle (Phase 10, docs/rules/12) — lưu varchar, kiểm bằng union ─────────
/**
 * `MANUAL` Admin bấm Đồng bộ ngay · `EVENT` sự kiện từ plugin `local_ewars` · `SCHEDULED` lịch 10 phút
 * (đã dò thấy thay đổi) · `NIGHTLY` đồng bộ đầy đủ mỗi đêm · `DUE_DATE` đúng lúc hết hạn nộp (Phase 10c).
 */
export const MOODLE_SYNC_TRIGGERS = [
  'MANUAL',
  'EVENT',
  'SCHEDULED',
  'NIGHTLY',
  'DUE_DATE',
] as const;
export type MoodleSyncTrigger = (typeof MOODLE_SYNC_TRIGGERS)[number];
export const MOODLE_SYNC_STATUSES = ['QUEUED', 'RUNNING', 'STAGED', 'NO_CHANGE', 'FAILED'] as const;
export type MoodleSyncStatus = (typeof MOODLE_SYNC_STATUSES)[number];
/** Chế độ đồng bộ của 1 khóa (docs/tich-hop-moodle.md 4a): Chạy tay (xem trước) / Tự động (tự xác nhận). */
export const MOODLE_SYNC_MODES = ['MANUAL', 'AUTO'] as const;
export type MoodleSyncMode = (typeof MOODLE_SYNC_MODES)[number];
/** Sự kiện đã nhận: `QUEUED` đã đặt job gom · `IGNORED` khóa không liên kết / không ở chế độ Tự động. */
export const MOODLE_EVENT_OUTCOMES = ['QUEUED', 'IGNORED'] as const;
export type MoodleEventOutcome = (typeof MOODLE_EVENT_OUTCOMES)[number];
/** Trạng thái kết nối Moodle ở lần gọi gần nhất (Phase 18b). */
export const MOODLE_CONNECTION_STATUSES = ['UP', 'DOWN'] as const;
export type MoodleConnectionStatus = (typeof MOODLE_CONNECTION_STATUSES)[number];

/** Loại thông báo chuông (docs/rules/11 `UpdateNotification`) — lưu varchar. */
export const UPDATE_NOTIFICATION_KINDS = [
  'EVALUATION',
  'MOODLE_DOWN',
  'MOODLE_UP',
  'MOODLE_REVIEW',
] as const;
export type UpdateNotificationKind = (typeof UPDATE_NOTIFICATION_KINDS)[number];

export enum ImportBatchStatus {
  UPLOADING = 'UPLOADING',
  VALIDATING = 'VALIDATING',
  STAGED = 'STAGED',
  LOADED = 'LOADED',
  RECONCILED = 'RECONCILED',
  REJECTED = 'REJECTED',
  DISCARDED = 'DISCARDED',
  ROLLED_BACK = 'ROLLED_BACK',
}

export const IMPORT_DATA_TYPES = [
  'STUDENT',
  /** Bộ dữ liệu của 1 lớp học phần — nhiều loại file trong 1 lô (docs/rules/12). */
  'COURSE_DATASET',
] as const;
export type ImportDataType = (typeof IMPORT_DATA_TYPES)[number];

export const IMPORT_ERROR_REASONS = [
  'INVALID_FORMAT',
  'STUDENT_NOT_FOUND',
  'CLASS_NOT_FOUND',
  'DUPLICATE',
  'OUT_OF_RANGE',
  'TERM_MISMATCH',
  'COURSE_MISMATCH',
  /** Ký hiệu điểm danh chưa được Admin xác nhận ghép P/L/E/A. */
  'UNMAPPED_STATUS',
  /** Sinh viên không thuộc nhóm / đối tượng của buổi, bài, tài liệu. */
  'NOT_IN_AUDIENCE',
] as const;
export type ImportErrorReason = (typeof IMPORT_ERROR_REASONS)[number];

// ── Cảnh báo (11) — danh sách hay mở rộng: varchar + union/Zod ──────
/** `Intervention.status`: đã thực hiện / cần theo dõi tiếp (có `nextFollowUpAt`). */
export const INTERVENTION_STATUSES = ['DONE', 'FOLLOW_UP'] as const;
export type InterventionStatus = (typeof INTERVENTION_STATUSES)[number];

/**
 * Sự kiện đánh giá làm phát sinh thông báo cho Cố vấn học tập (docs/rules/06). Thư Cố vấn học tập
 * gửi sinh viên (Phase 12) dùng `event = 'STUDENT_MESSAGE'` riêng — xem `student-email.service`.
 */
export const NOTIFICATION_EVENTS = ['CREATED', 'REOPENED', 'SEVERITY_INCREASED'] as const;
export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[number];

/** Cảnh báo chưa đóng — Cố vấn học tập còn phải xử lý. */
export const OPEN_ALERT_STATUSES: readonly AlertStatus[] = [
  AlertStatus.OPEN,
  AlertStatus.ACKNOWLEDGED,
  AlertStatus.IN_PROGRESS,
  AlertStatus.REOPENED,
];
