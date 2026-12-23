import { DataCompletenessLevel, DataStatus } from '@/db/enums';
import type { RiskComponent } from '@/db/entities/risk-score-log.entity';
import { type RiskScoreConfig } from './config';
import { absences, dueAndMissed, inactiveSessions } from './measures';
import { type EnrollmentFacts } from './types';

export interface RiskScoreResult {
  value: number | null;
  level: DataCompletenessLevel;
  components: RiskComponent[];
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Gộp DataStatus nhiều Enrollment: có 1 AVAILABLE → AVAILABLE; tất cả N/A → N/A. */
function groupStatus(statuses: readonly DataStatus[]): DataStatus {
  if (statuses.includes(DataStatus.AVAILABLE)) return DataStatus.AVAILABLE;
  if (statuses.length > 0 && statuses.every((s) => s === DataStatus.NOT_APPLICABLE)) {
    return DataStatus.NOT_APPLICABLE;
  }
  return statuses.find((s) => s !== DataStatus.NOT_APPLICABLE) ?? DataStatus.MISSING;
}

function component(
  group: RiskComponent['group'],
  status: DataStatus,
  weight: number,
  raw: number | null,
  normalize: (raw: number) => number,
): RiskComponent {
  // Nhóm AVAILABLE mà không tính được con số (mẫu số 0) → coi như thiếu, KHÔNG ghi "an toàn".
  if (status === DataStatus.AVAILABLE && raw === null) {
    return { group, status: DataStatus.MISSING, weight, rawValue: null, normalized: null };
  }
  return {
    group,
    status,
    weight,
    rawValue: status === DataStatus.AVAILABLE ? raw : null,
    normalized: status === DataStatus.AVAILABLE && raw !== null ? clamp01(normalize(raw)) : null,
  };
}

/** Điểm danh: `ΣV / ΣT` trên các Enrollment điểm danh AVAILABLE, chuẩn hóa theo ngưỡng 20%. */
function attendance(facts: readonly EnrollmentFacts[], c: RiskScoreConfig): RiskComponent {
  let v = 0;
  let t = 0;
  for (const f of facts) {
    if (f.attendance.status !== DataStatus.AVAILABLE) continue;
    v += absences(f.attendance.held, c.attendance.countExcused);
    t += f.attendance.total;
  }
  return component(
    'ATTENDANCE',
    groupStatus(facts.map((f) => f.attendance.status)),
    c.weights.attendance,
    t > 0 ? v / t : null,
    (raw) => raw / c.attendance.normalizer,
  );
}

/** Bài: `ΣB / ΣD` trên các Enrollment bài AVAILABLE. */
function lms(facts: readonly EnrollmentFacts[], c: RiskScoreConfig): RiskComponent {
  let b = 0;
  let d = 0;
  for (const f of facts) {
    if (f.lms.status !== DataStatus.AVAILABLE) continue;
    const { due, missed } = dueAndMissed(f);
    b += missed.length;
    d += due.length;
  }
  return component(
    'LMS',
    groupStatus(facts.map((f) => f.lms.status)),
    c.weights.lms,
    d > 0 ? b / d : null,
    (raw) => raw,
  );
}

/** Truy cập: trung bình `min(1, K / normalizerSessions)` trên Enrollment truy cập AVAILABLE có lịch buổi. */
function engagement(facts: readonly EnrollmentFacts[], c: RiskScoreConfig): RiskComponent {
  const values = facts
    .filter((f) => f.engagement.status === DataStatus.AVAILABLE && f.engagement.hasSchedule)
    .map((f) => Math.min(1, inactiveSessions(f).count / c.engagement.normalizerSessions));
  return component(
    'ENGAGEMENT',
    groupStatus(facts.map((f) => f.engagement.status)),
    c.weights.engagement,
    values.length > 0 ? values.reduce((s, x) => s + x, 0) / values.length : null,
    (raw) => raw,
  );
}

/**
 * Điểm ưu tiên (docs/rules/08) — CHỈ để hiển thị / sắp xếp, không tạo cảnh báo.
 * Nhóm không AVAILABLE bị loại khỏi tử và mẫu; FULL = mọi nhóm áp dụng được đều AVAILABLE;
 * INSUFFICIENT = không nhóm nào AVAILABLE (`value` NULL, không hiển thị như "rủi ro thấp").
 */
export function computeRiskScore(
  facts: readonly EnrollmentFacts[],
  config: RiskScoreConfig,
): RiskScoreResult {
  const active = facts.filter((f) => !f.input.withdrawn);
  const components = [attendance(active, config), lms(active, config), engagement(active, config)];
  const applicable = components.filter((x) => x.status !== DataStatus.NOT_APPLICABLE);
  const available = components.filter((x) => x.status === DataStatus.AVAILABLE);
  const weightSum = available.reduce((sum, x) => sum + x.weight, 0);
  if (available.length === 0 || weightSum === 0) {
    return { value: null, level: DataCompletenessLevel.INSUFFICIENT, components };
  }
  const value = available.reduce((sum, x) => sum + x.weight * (x.normalized ?? 0), 0) / weightSum;
  return {
    value,
    level:
      available.length === applicable.length
        ? DataCompletenessLevel.FULL
        : DataCompletenessLevel.PARTIAL,
    components,
  };
}
