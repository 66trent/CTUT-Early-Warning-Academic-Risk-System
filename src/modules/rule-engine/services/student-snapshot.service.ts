import { type EntityManager } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { Enrollment } from '@/db/entities/enrollment.entity';
import { type Term } from '@/db/entities/term.entity';
import { AttendanceMark, type DataStatus } from '@/db/enums';
import { type RiskScoreConfig } from '../evaluator/config';
import { activeConditions } from '../evaluator/engine';
import { buildEnrollmentFacts } from '../evaluator/facts';
import { absences, dueAndMissed } from '../evaluator/measures';
import { examBanSettings } from '../evaluator/rules/att-01';
import { buildSectionFacts } from '../evaluator/section';
import { type EnrollmentFacts, type SectionFacts } from '../evaluator/types';
import { loadSectionInputs, loadStudentInputs, sectionKeyOf } from './evaluation-loader';
import { loadActiveRuleSet } from './rule-config.service';
import { latestEvaluatedAsOf } from './term-evaluator';

/** Số liệu của 1 học phần tại mốc dữ liệu — cùng phép tính với luật (docs/rules/08). */
export interface CourseSnapshotDto {
  enrollmentId: string;
  attendance: {
    status: DataStatus;
    /** Buổi đã học (đã điểm danh, không nghi lỗi) của em. */
    held: number;
    /** Buổi vắng trong số đã học — đếm như ATT-01 đang áp dụng (có tính vắng có phép hay không). */
    absent: number;
    unexcused: number;
    /** Tổng số buổi của em cả học kỳ — mẫu số của ATT-01. */
    total: number;
    /** Tỷ lệ vắng cộng dồn (%) sau từng buổi đã học — biểu đồ hồ sơ. */
    points: { date: string; rate: number }[];
    /** Các buổi vắng trong số đã học, cũ trước. */
    absences: { date: string; excused: boolean }[];
  };
  lms: {
    status: DataStatus;
    /** Bài áp dụng cho em đã đăng tại mốc. */
    total: number;
    due: number;
    /** Bài đến hạn đã nộp (lần nộp đầu ≤ mốc). */
    submitted: number;
    late: number;
    missed: number;
  };
  engagement: {
    status: DataStatus;
    lastLearningAt: string | null;
    resources: number;
    viewed: number;
  };
}

export interface AttendanceThresholdDto {
  /** Ngưỡng phần trăm cấm thi của ATT-01 đang áp dụng (VD 20 = vượt 20%). */
  percent: number;
  /** Có tính buổi vắng có phép không (cùng cách luật tính). */
  countExcused: boolean;
}

export interface StudentSnapshotDto {
  /** Mốc dữ liệu của số liệu. */
  asOf: string;
  /** Tuần đang chạy lại; NULL ở học kỳ thường. */
  week: number | null;
  threshold: AttendanceThresholdDto | null;
  courses: CourseSnapshotDto[];
}

function toDto(f: EnrollmentFacts, countExcused: boolean): CourseSnapshotDto {
  const held = f.attendance.held;
  const { due, missed } = dueAndMissed(f);
  const submitted = due.filter((a) => a.submittedAt !== null);
  const resources = f.engagement.resources;
  return {
    enrollmentId: f.input.enrollmentId,
    attendance: {
      status: f.attendance.status,
      held: held.length,
      absent: absences(held, countExcused),
      unexcused: held.filter((h) => h.mark === AttendanceMark.A).length,
      total: f.attendance.total,
      points: held.map((h, i) => ({
        date: h.session.startAt.toISOString(),
        rate:
          f.attendance.total > 0
            ? Math.round(
                (absences(held.slice(0, i + 1), countExcused) / f.attendance.total) * 1000,
              ) / 10
            : 0,
      })),
      absences: held
        .filter((h) => h.mark === AttendanceMark.A || h.mark === AttendanceMark.E)
        .map((h) => ({
          date: h.session.startAt.toISOString(),
          excused: h.mark === AttendanceMark.E,
        })),
    },
    lms: {
      status: f.lms.status,
      total: f.lms.activities.length,
      due: due.length,
      submitted: submitted.length,
      late: submitted.filter(
        (a) => a.dueAt !== null && a.submittedAt !== null && a.submittedAt > a.dueAt,
      ).length,
      missed: missed.length,
    },
    engagement: {
      status: f.engagement.status,
      lastLearningAt: f.engagement.lastLearningAt?.toISOString() ?? null,
      resources: resources.length,
      viewed: resources.filter((r) => f.engagement.viewedAt.has(r.resourceId)).length,
    },
  };
}

async function sectionsOf(
  em: EntityManager,
  term: Term,
  sectionCodes: readonly string[],
  asOf: Date,
  config: RiskScoreConfig,
): Promise<Map<string, SectionFacts>> {
  const sections = new Map<string, SectionFacts>();
  for (const input of await loadSectionInputs(em, term, null, sectionCodes)) {
    sections.set(
      sectionKeyOf(input.courseId, input.sectionCode),
      buildSectionFacts(input, asOf, config),
    );
  }
  return sections;
}

/** Mốc của số liệu: lần đánh giá gần nhất; chưa đánh giá → hôm nay (không quá ngày kết thúc). */
async function snapshotAsOf(em: EntityManager, term: Term): Promise<Date | null> {
  const evaluated = await latestEvaluatedAsOf(em, term);
  if (evaluated || term.isReplay) return evaluated;
  const now = new Date();
  return now < term.endDate ? now : term.endDate;
}

/**
 * Số liệu theo buổi / bài / truy cập của 1 sinh viên, tính đến mốc của lần đánh giá gần nhất (học
 * kỳ chạy lại: hết tuần đang chạy lại — không "biết trước" tuần sau). NULL khi học kỳ chạy lại chưa
 * chạy tuần nào. Chỉ đọc; gọi SAU kiểm tra phạm vi ở trang.
 */
export async function getStudentSnapshot(
  studentId: string,
  term: Term,
): Promise<StudentSnapshotDto | null> {
  const em = (await getDataSource()).manager;
  const asOf = await snapshotAsOf(em, term);
  if (!asOf) return null;
  const { config, activeRules } = await loadActiveRuleSet(em);
  // Cùng cách đếm vắng với ATT-01 đang áp dụng → số trên hồ sơ khớp lý do cảnh báo.
  const { countExcused, limitPercent } = examBanSettings(activeConditions(activeRules));
  const enrollments = await em.find(Enrollment, {
    where: { studentId, termId: term.termId },
    select: { sectionCode: true },
  });
  const sectionCodes = [...new Set(enrollments.flatMap((e) => e.sectionCode ?? []))];
  const sections = await sectionsOf(em, term, sectionCodes, asOf, config);
  const [input] = await loadStudentInputs(em, term.termId, [studentId], sections);
  return {
    asOf: asOf.toISOString(),
    week: term.isReplay ? term.replayWeek : null,
    threshold: limitPercent === null ? null : { percent: limitPercent, countExcused },
    courses: (input?.enrollments ?? []).map((e) =>
      toDto(buildEnrollmentFacts(e, asOf, config), countExcused),
    ),
  };
}
