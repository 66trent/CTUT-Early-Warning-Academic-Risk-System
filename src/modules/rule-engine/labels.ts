import { EvaluationRunStatus, EvaluationTrigger, RuleGroup, RuleStatus } from '@/db/enums';

/** Lời văn cho người dùng — không hiện mã kỹ thuật trên giao diện (docs/rules/07). Dùng được ở client. */
export const RUN_STATUS_LABELS: Record<EvaluationRunStatus, string> = {
  [EvaluationRunStatus.QUEUED]: 'Đang chờ',
  [EvaluationRunStatus.RUNNING]: 'Đang chạy',
  [EvaluationRunStatus.COMPLETED]: 'Hoàn tất',
  [EvaluationRunStatus.FAILED]: 'Lỗi',
};

export const RUN_TRIGGER_LABELS: Record<EvaluationTrigger, string> = {
  [EvaluationTrigger.AUTO_AFTER_IMPORT]: 'Tự động sau khi nhập',
  [EvaluationTrigger.MANUAL]: 'Admin chạy',
  [EvaluationTrigger.SCHEDULED]: 'Tự động theo lịch',
  [EvaluationTrigger.TERM_CLOSING]: 'Chốt học kỳ (lần cuối)',
  [EvaluationTrigger.REPLAY_WEEK]: 'Chạy lại theo tuần',
};

export const RULE_GROUP_LABELS: Record<RuleGroup, string> = {
  [RuleGroup.ATTENDANCE]: 'Điểm danh',
  [RuleGroup.LMS]: 'Bài (trắc nghiệm, nộp bài)',
  [RuleGroup.ACADEMIC]: 'Học lực (đã ngừng)',
  [RuleGroup.COMBINED]: 'Kết hợp',
  [RuleGroup.EXCEPTION]: 'Ngoại lệ',
  [RuleGroup.ENGAGEMENT]: 'Truy cập',
  [RuleGroup.RISK_SCORE]: 'Điểm ưu tiên',
};

export const RULE_STATUS_LABELS: Record<RuleStatus, string> = {
  [RuleStatus.DRAFT]: 'Bản nháp',
  [RuleStatus.ACTIVE]: 'Đang áp dụng',
  [RuleStatus.INACTIVE]: 'Đã thay thế',
  [RuleStatus.ARCHIVED]: 'Đã bỏ',
};

/** Mô tả ngắn từng luật (docs/rules/08) — giúp người cấu hình hiểu ngưỡng đang sửa. */
export const RULE_DESCRIPTIONS: Record<string, string> = {
  'ATT-01':
    'Tỷ lệ buổi vắng (có phép và không phép) trên tổng số buổi cả học kỳ của học phần. Quy chế: vắng vượt quá 20% bị cấm thi, hệ thống chỉ cảnh báo và nhắc số buổi còn được vắng.',
  'ATT-03': 'Số buổi đi trễ trong học phần.',
  'ATT-04': 'Số buổi vắng liên tiếp gần nhất (tính cả vắng có phép).',
  'ATT-05':
    'Dự báo vắng vượt ngưỡng cấm thi nếu giữ nhịp vắng hiện tại tới hết học phần. Không xét khi đã vượt ngưỡng. Ngưỡng cấm thi và cách tính vắng có phép lấy theo ATT-01 đang áp dụng.',
  'LMS-02': 'Điểm các bài gần nhất đã có điểm đều thấp hơn ngưỡng (theo thang điểm của bài).',
  'LMS-04': 'Số bài và tỷ lệ bài nộp sau hạn trong các bài đã đến hạn.',
  'LMS-05': 'Số bài và tỷ lệ bài đã đến hạn mà sinh viên không nộp.',
  'LMS-06': 'Số bài đến hạn liên tiếp gần nhất mà sinh viên không nộp.',
  'LMS-07': 'Tỷ lệ bài nộp trong những giờ cuối trước hạn, chỉ xét bài mở nộp đủ lâu.',
  'LMS-08':
    'Thời gian làm bài trắc nghiệm ngắn bất thường so với cả lớp (dưới một phần thời gian trung vị).',
  'ENG-01':
    'Số buổi học đã diễn ra kể từ lần cuối sinh viên có hoạt động học (mở tài liệu, làm bài, diễn đàn).',
  'ENG-02': 'Số ngày có hoạt động học mỗi tuần gần đây giảm mạnh so với các tuần trước đó.',
  'ENG-03': 'Tỷ lệ tài liệu đã đăng tới buổi gần nhất mà sinh viên mở xem.',
  'COMB-01':
    'Nhiều nguồn (điểm danh, bài, truy cập) cùng có dấu hiệu từ mức Trung bình trên 1 học phần.',
  'RISK-SCORE':
    'Trọng số điểm ưu tiên theo 3 nhóm (điểm danh, bài, truy cập) và tham số dữ liệu dùng chung (thời hạn điểm danh, số bài tối thiểu, độ trễ nhật ký).',
};

/** Nhãn trường trong `condition`. Khóa `MÃ_LUẬT:trường` ghi đè nhãn chung khi nghĩa khác. */
export const CONDITION_FIELD_LABELS: Record<string, string> = {
  countExcused: 'Tính cả vắng có phép',
  bands: 'Các mức cảnh báo',
  percent: 'Tỷ lệ (%)',
  min: 'Số buổi từ',
  'ATT-01:percent': 'Tỷ lệ vắng (%)',
  'ATT-03:minLate': 'Số buổi đi trễ từ',
  'ATT-04:min': 'Số buổi vắng liên tiếp từ',
  minSessions: 'Chỉ xét khi đã học từ (buổi)',
  minAbsences: 'và đã vắng từ (buổi)',
  limitPercent: 'Ngưỡng cấm thi theo quy chế: vắng vượt quá (%)',
  'LMS-04:percent': 'và tỷ lệ bài nộp trễ từ (% bài đến hạn)',
  minMissed: 'Số bài không nộp từ',
  'LMS-05:percent': 'Tỷ lệ bài không nộp từ (% bài đến hạn)',
  'LMS-06:min': 'Số bài liên tiếp không nộp từ',
  minOpenHours: 'Chỉ xét bài mở nộp từ (giờ)',
  minSubmissions: 'Chỉ xét khi đã nộp từ (bài)',
  lastHours: 'Nộp trong số giờ cuối trước hạn',
  'LMS-07:percent': 'Tỷ lệ bài nộp sát hạn từ (%)',
  minSubmitters: 'Chỉ xét bài có số sinh viên nộp từ',
  fastPercent: 'Thời gian làm dưới (% trung vị của lớp)',
  minQuizzes: 'Số bài làm quá nhanh từ',
  'ENG-01:min': 'Số buổi không có hoạt động học từ',
  recentWeeks: 'Số tuần gần nhất cần so',
  minBaselineWeeks: 'Cần số tuần trước đó từ',
  dropPercent: 'Giảm từ (% so với các tuần trước)',
  minBaselineDaysPerWeek: 'Chỉ xét khi trước đó trung bình mỗi tuần từ (ngày có hoạt động)',
  minResources: 'Chỉ xét khi đã đăng từ (tài liệu)',
  openPercent: 'Tỷ lệ tài liệu đã mở dưới (%)',
  op: 'So sánh',
  severity: 'Mức cảnh báo',
  minLate: 'Số bài nộp trễ từ',
  recentCount: 'Số bài có điểm gần nhất cần xét',
  thresholdPercent: 'Điểm dưới (% thang điểm của bài)',
  minGroups: 'Số nguồn dữ liệu cùng có dấu hiệu từ',
  minSeverity: 'Tính dấu hiệu từ mức',
  weights: 'Trọng số điểm ưu tiên',
  attendance: 'Điểm danh',
  normalizer: 'Tỷ lệ vắng ứng với rủi ro tối đa (0–1)',
  participationThreshold: 'Bài trắc nghiệm không có hạn nộp: đến hạn khi tỷ lệ đã nộp từ (0–1)',
  graceDays: 'và đã qua (ngày) kể từ lượt làm đầu tiên',
  lms: 'Bài (trắc nghiệm, nộp bài)',
  engagement: 'Truy cập',
  takeGraceHours: 'Buổi chưa điểm danh sau (giờ) thì coi là bỏ sót',
  maxUntakenPercent: 'Buổi bỏ sót hoặc nghi lỗi vượt quá (% buổi đã học) thì coi là quá hạn',
  minDueActivities: 'Cần số bài đến hạn từ',
  normalizerSessions: 'Số buổi không hoạt động ứng với rủi ro tối đa',
  logLagDays: 'Nhật ký khóa trễ quá (ngày) thì coi là quá hạn',
};

/** Nhãn giá trị liệt kê trong `condition` (mức cảnh báo dùng SEVERITY_LABELS). */
export const CONDITION_ENUM_LABELS: Record<string, string> = {
  gte: 'Từ (≥)',
  gt: 'Vượt quá (>)',
};

export function conditionFieldLabel(ruleCode: string, key: string): string {
  return CONDITION_FIELD_LABELS[`${ruleCode}:${key}`] ?? CONDITION_FIELD_LABELS[key] ?? key;
}

/** Loại cảnh báo chất lượng dữ liệu trong kết quả lần chạy (docs/rules/08). */
export const DATA_WARNING_LABELS: Record<string, string> = {
  SESSION_UNTAKEN: 'Buổi đã học quá hạn mà chưa điểm danh',
  SESSION_SUSPECT: 'Buổi điểm danh nghi lỗi (không em nào có mặt hoặc đi trễ)',
  ACTIVITY_SUSPECT: 'Bài đã đến hạn mà không em nào nộp (không tính)',
  ATTENDANCE_STALE: 'Điểm danh quá hạn (nhiều buổi bỏ sót hoặc nghi lỗi)',
  FEW_ACTIVITIES: 'Học phần có ít bài hơn mức tối thiểu',
  SCHEDULE_GREW: 'Buổi học được thêm muộn vào lịch',
  CLASS_NO_LEARNING: 'Buổi cả lớp không có thao tác học (không tính cho nhóm truy cập)',
  UNEVEN_DURATION: 'Thời lượng các buổi chênh lệch nhiều',
  NO_DUE_DATE: 'Bài không có hạn nộp',
  GRADE_TIME_UNKNOWN: 'Điểm không rõ lúc có điểm (không dùng)',
  OVERRIDE_TIME_UNKNOWN: 'Gia hạn riêng không rõ lúc đặt',
  MAX_SCORE_MISSING: 'Bài thiếu thang điểm tối đa',
};
