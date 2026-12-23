/**
 * Kiểu dữ liệu vào/ra của evaluator (docs/rules/08). Hàm thuần: KHÔNG import
 * next/*, DataSource hay repository — nhận dữ liệu đã nạp sẵn (bảng theo buổi / bài / ngày của
 * Phase 14), trả kết quả.
 */
import { type z } from 'zod';
import {
  type AttendanceMark,
  type DataStatus,
  type LmsActivityType,
  type RuleGroup,
  type Severity,
} from '@/db/enums';
import { type RiskScoreConfig } from './config';

export type SnapshotValue = string | number | boolean | null;

export interface RuleHit {
  severity: Severity;
  reason: string;
  inputSnapshot: Record<string, SnapshotValue>;
}

export interface RuleOutcome {
  hit: RuleHit | null;
}

/** 1 buổi học của lớp học phần (`ClassSession`). */
export interface SessionInput {
  sessionId: string;
  sessionKey: string;
  startAt: Date;
  durationMinutes: number;
  /** NULL = buổi của cả lớp; khác NULL = buổi của 1 nhóm. */
  groupId: string | null;
  /** Lúc giảng viên tạo buổi — NULL = nguồn không có (coi như có từ đầu học kỳ). */
  sourceCreatedAt: Date | null;
}

/** Trạng thái điểm danh 1 em ở 1 buổi (`SessionAttendance`). */
export interface MarkInput {
  enrollmentId: string;
  sessionId: string;
  mark: AttendanceMark;
  /** Lúc ghi / sửa — NULL = coi như ghi lúc buổi học (giới hạn docs/rules/08). */
  recordedAt: Date | null;
}

/** Lượt làm trắc nghiệm (chỉ thời điểm — điểm ở `LmsGrade`). */
export interface AttemptInput {
  activityId: string;
  attemptNumber: number;
  startedAt: Date;
  submittedAt: Date | null;
}

/** Đối tượng áp dụng của bài / tài liệu (`ContentAudience`). */
export interface AudienceInput {
  restricted: boolean;
  groupIds: readonly string[];
  enrollmentIds: readonly string[];
}

export interface ActivityInput extends AudienceInput {
  activityId: string;
  activityKey: string;
  activityType: LmsActivityType;
  name: string;
  /** Hạn chung — NULL = không có hạn. */
  dueAt: Date | null;
  /** Giờ "cho nộp từ" / giờ mở. */
  opensAt: Date | null;
  /** Lúc bài được thêm vào khóa. */
  addedAt: Date | null;
  maxScore: number | null;
  /** Hạn riêng theo nhóm (`LmsDueOverride` có `groupId`). */
  groupOverrides: readonly { groupId: string; dueAt: Date; setAt: Date | null }[];
}

export interface ResourceInput extends AudienceInput {
  resourceId: string;
  name: string;
  postedAt: Date;
}

/** Thành viên lớp học phần — dùng cho phép tính của cả lớp (trắc nghiệm không hạn, trung vị). */
export interface SectionMemberInput {
  enrollmentId: string;
  withdrawn: boolean;
  enrolledAt: Date | null;
  groupIds: readonly string[];
  attempts: readonly AttemptInput[];
  /** Lần nộp đầu của từng nộp bài (không có thì lần sửa cuối) — để nhận ra bài nghi lỗi. */
  submissions: readonly { activityId: string; submittedAt: Date }[];
}

/** Số liệu chất lượng đếm sẵn ở tầng nạp (không cần cho luật). */
export interface SectionQualityCounts {
  gradeTimeUnknown: number;
  overrideTimeUnknown: number;
  maxScoreMissing: number;
}

/** Dữ liệu 1 lớp học phần × học kỳ. */
export interface SectionInput {
  termId: string;
  courseId: string;
  courseName: string;
  sectionCode: string;
  /** 00:00 ngày bắt đầu học kỳ (giờ Việt Nam) — gốc tính tuần học. */
  termStart: Date;
  sessions: readonly SessionInput[];
  marks: readonly MarkInput[];
  activities: readonly ActivityInput[];
  resources: readonly ResourceInput[];
  members: readonly SectionMemberInput[];
  /** `SectionSourceCoverage` — NULL = chưa có nguồn nào khai báo phủ. */
  coverage: { logUntil: Date | null; plannedActivityCount: number | null } | null;
  quality: SectionQualityCounts;
  /**
   * Ngày (giờ Việt Nam) có ít nhất 1 thành viên lớp có thao tác học, kèm lúc thao tác học sớm nhất
   * trong ngày (NULL = coi như cuối ngày). Buổi / tuần cả lớp không ai học không tính cho nhóm
   * truy cập — hiện tượng của lớp, không phải của em (docs/rules/08).
   */
  classLearning: readonly { activityDate: string; firstLearningAt: Date | null }[];
}

export type SessionState =
  /** Chưa học tại asOf. */
  | 'UPCOMING'
  /** Đã học, chưa điểm danh, còn trong hạn chờ. */
  | 'PENDING'
  /** Đã học, chưa điểm danh, quá hạn chờ (bỏ sót). */
  | 'UNTAKEN'
  /** Đã điểm danh mà không em nào có mặt / đi trễ (nghi lỗi). */
  | 'SUSPECT'
  /** Đã điểm danh, dùng được. */
  | 'TAKEN';

export interface SessionFact {
  session: SessionInput;
  state: SessionState;
  endAt: Date;
  /** Đã được tạo tại asOf (vào `T`). */
  created: boolean;
  /** Đã học quá hạn chờ điểm danh tại asOf. */
  pastGrace: boolean;
}

/** Dữ kiện 1 lớp học phần tại asOf — tính 1 lần, dùng chung cho mọi em của lớp. */
export interface SectionFacts {
  input: SectionInput;
  asOf: Date;
  sessions: readonly SessionFact[];
  /** Trạng thái điểm danh nhìn thấy tại asOf: enrollmentId → sessionId → dấu. */
  marks: ReadonlyMap<string, ReadonlyMap<string, AttendanceMark>>;
  /** Có trạng thái trùng (1 em 2 dấu / 1 buổi) hoặc trỏ buổi lạ: enrollmentId bị INVALID. */
  invalidEnrollments: ReadonlySet<string>;
  /** Hạn suy ra của trắc nghiệm không có hạn (mốc thỏa cả 2 điều kiện), nếu đã đến hạn. */
  inferredQuizDue: ReadonlyMap<string, Date>;
  /** Thời gian làm lượt nộp đầu (giây) của các em đã nộp tại asOf, theo trắc nghiệm. */
  quizDurations: ReadonlyMap<string, readonly number[]>;
  /** Ngày có thao tác học của lớp, nhìn thấy tại asOf. */
  classLearningDays: ReadonlySet<string>;
  /**
   * Bài nghi lỗi tại asOf: đã đến hạn mà không em nào thuộc đối tượng của bài nộp (bài chỉ để nhập
   * điểm bài làm giấy, bài không dùng) — loại khỏi D, B của mọi em (docs/rules/08).
   */
  suspectActivities: ReadonlySet<string>;
}

/** Dữ liệu riêng của 1 Enrollment (nạp theo lô sinh viên). */
export interface EnrollmentInput {
  enrollmentId: string;
  courseId: string;
  courseName: string;
  withdrawn: boolean;
  enrolledAt: Date | null;
  groupIds: readonly string[];
  section: SectionFacts | null;
  /** Lượt làm trắc nghiệm của em. */
  attempts: readonly AttemptInput[];
  submissions: readonly {
    activityId: string;
    submittedAt: Date | null;
    firstSubmittedAt: Date | null;
  }[];
  grades: readonly {
    activityId: string;
    score: number;
    maxScore: number | null;
    gradedAt: Date | null;
  }[];
  /** Gia hạn cá nhân (`LmsDueOverride` có `enrollmentId`). */
  personalOverrides: readonly { activityId: string; dueAt: Date; setAt: Date | null }[];
  views: readonly { resourceId: string; firstViewedAt: Date }[];
  daily: readonly {
    /** `YYYY-MM-DD` giờ Việt Nam. */
    activityDate: string;
    learningActions: number;
    lastLearningAt: Date | null;
  }[];
}

export interface StudentInput {
  studentId: string;
  termId: string;
  enrollments: readonly EnrollmentInput[];
}

/** 1 buổi trong `H` của em. */
export interface HeldMark {
  session: SessionInput;
  mark: AttendanceMark;
}

/** 1 bài của em tại asOf. */
export interface ActivityFact {
  activity: ActivityInput;
  /** Hạn của em (gia hạn → hạn nhóm → hạn chung → hạn suy ra); NULL = không có hạn. */
  dueAt: Date | null;
  due: boolean;
  /** Bài nghi lỗi (đã đến hạn với em mà cả lớp / nhóm không ai nộp) — không vào D, B. */
  suspect: boolean;
  /** Lúc nộp (lần nộp đầu) nếu đã nộp tại asOf. */
  submittedAt: Date | null;
}

export interface EnrollmentFacts {
  input: EnrollmentInput;
  attendance: {
    status: DataStatus;
    /** Tổng số buổi của em cả học kỳ (đã tạo tại asOf, gồm cả bỏ sót và nghi lỗi). */
    total: number;
    held: readonly HeldMark[];
    untaken: number;
    suspect: number;
    /** Buổi còn lại: chưa học, hoặc vừa học đang chờ điểm danh (ATT-05). */
    remaining: number;
  };
  lms: {
    status: DataStatus;
    /** Bài áp dụng cho em, theo thứ tự (hạn của em, mã bài). */
    activities: readonly ActivityFact[];
  };
  engagement: {
    status: DataStatus;
    /** Lớp học phần có lịch buổi (ENG-* cần). */
    hasSchedule: boolean;
    /** Buổi của em đã học, không nghi lỗi, theo thời gian. */
    sessions: readonly SessionFact[];
    /** Buổi trong `sessions` mà lớp có thao tác học từ buổi đó tới buổi kế tiếp (ENG-01, điểm ưu tiên). */
    activeSessions: readonly SessionFact[];
    /** Lần có hoạt động học gần nhất tại asOf. */
    lastLearningAt: Date | null;
    /** Ngày (giờ Việt Nam) có hoạt động học tại asOf. */
    learningDays: ReadonlySet<string>;
    /** Tài liệu của em đã đăng tại asOf. */
    resources: readonly ResourceInput[];
    /** Tài liệu em đã mở tại asOf → lần mở đầu. */
    viewedAt: ReadonlyMap<string, Date>;
  };
}

/** Nguồn tín hiệu cho COMB-01. */
export type SignalSource = 'ATTENDANCE' | 'LMS' | 'ENGAGEMENT';

export interface RuleMeta {
  ruleCode: string;
  ruleName: string;
  ruleGroup: RuleGroup;
  scope: 'PER_COURSE';
  priority: number;
  /** Nguồn tính vào COMB-01; NULL = không tính (luật mức thấp, luật kết hợp). */
  signal: SignalSource | null;
  /** Nhóm dữ liệu phải AVAILABLE thì luật mới chạy (ngoại lệ bước 3). */
  requires: 'ATTENDANCE' | 'LMS' | 'ENGAGEMENT' | null;
  /**
   * Luật thử nghiệm (docs/rules/08 "Luật thử nghiệm"): mức thấp, chỉ hiện trong ứng dụng — không
   * email, không vào email Cố vấn học tập gửi sinh viên, không tính vào COMB-01.
   */
  experimental?: true;
}

export interface PriorHit {
  ruleCode: string;
  signal: SignalSource | null;
  severity: Severity;
}

export interface RuleContext {
  facts: EnrollmentFacts;
  asOf: Date;
  config: RiskScoreConfig;
  priorHits: readonly PriorHit[];
  /**
   * Điều kiện đang áp dụng của mọi luật trong lần chạy (theo mã luật) — cho luật định nghĩa theo
   * luật khác (ATT-05 dùng ngưỡng cấm thi của ATT-01).
   */
  conditions: ReadonlyMap<string, unknown>;
}

export interface RuleDefinition<C = unknown> {
  meta: RuleMeta;
  stage: 'BASE' | 'COMBINED';
  conditionSchema: z.ZodType<C>;
  defaultCondition: C;
  maxSeverity(condition: C): Severity;
  evaluate(ctx: RuleContext, condition: C): RuleOutcome;
}

/** Phiên bản ACTIVE đã nạp + condition đã parse của 1 luật. */
export interface ActiveRule {
  ruleVersionId: string;
  condition: unknown;
}

export interface TriggerOutput extends RuleHit {
  ruleCode: string;
  ruleVersionId: string;
  scopeId: string;
}
