import { type EntityManager } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { Enrollment } from '@/db/entities/enrollment.entity';
import { type Term } from '@/db/entities/term.entity';
import { AttendanceMark, type DataStatus } from '@/db/enums';
import { type RiskScoreConfigV3 } from '../evaluator/v3/config';
import { activeConditions } from '../evaluator/v3/engine';
import { buildEnrollmentFactsV3 } from '../evaluator/v3/facts';
import { absences, dueAndMissed } from '../evaluator/v3/measures';
import { examBanSettings } from '../evaluator/v3/rules/att-01';
import { buildSectionFacts } from '../evaluator/v3/section';
import { type EnrollmentFactsV3, type SectionFacts } from '../evaluator/v3/types';
import { loadSectionInputs, loadStudentInputsV3, sectionKeyOf } from './evaluation-loader-v3';
import { loadActiveRuleSetV3 } from './rule-config.service';
import { replayAsOf } from './term-evaluator';

/** Số liệu bộ 3 của 1 học phần tại mốc dữ liệu — cùng phép tính với luật (docs/rules/08 bản 3). */
export interface CourseSnapshotV3Dto {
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

export interface StudentSnapshotV3Dto {
  /** Mốc dữ liệu (hết tuần đang chạy lại). */
  asOf: string;
  week: number;
  courses: CourseSnapshotV3Dto[];
}

function toDto(f: EnrollmentFactsV3, countExcused: boolean): CourseSnapshotV3Dto {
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
  courseIds: readonly string[],
  asOf: Date,
  config: RiskScoreConfigV3,
): Promise<Map<string, SectionFacts>> {
  // 1 lần cho mọi học phần của em (mỗi lần nạp đọc bảng của cả học kỳ).
  const sections = new Map<string, SectionFacts>();
  for (const input of await loadSectionInputs(em, term, courseIds)) {
    sections.set(
      sectionKeyOf(input.courseId, input.sectionCode),
      buildSectionFacts(input, asOf, config),
    );
  }
  return sections;
}

/**
 * Số liệu theo buổi / bài / truy cập của 1 sinh viên ở học kỳ chạy lại, tính đến hết tuần đang
 * chạy lại (không "biết trước" tuần sau). NULL khi không phải học kỳ chạy lại hoặc chưa chạy tuần
 * nào. Chỉ đọc; gọi SAU kiểm tra phạm vi ở trang.
 */
export async function getStudentSnapshotV3(
  studentId: string,
  term: Term,
): Promise<StudentSnapshotV3Dto | null> {
  const asOf = replayAsOf(term);
  if (!asOf || !term.replayWeek) return null;
  const em = (await getDataSource()).manager;
  const { config, activeRules } = await loadActiveRuleSetV3(em);
  // Cùng cách đếm vắng với ATT-01 đang áp dụng → số trên hồ sơ khớp lý do cảnh báo.
  const { countExcused } = examBanSettings(activeConditions(activeRules));
  const enrollments = await em.find(Enrollment, {
    where: { studentId, termId: term.termId },
    select: { courseId: true },
  });
  const courseIds = [...new Set(enrollments.map((e) => e.courseId))];
  const sections = await sectionsOf(em, term, courseIds, asOf, config);
  const [input] = await loadStudentInputsV3(em, term.termId, [studentId], sections);
  return {
    asOf: asOf.toISOString(),
    week: term.replayWeek,
    courses: (input?.enrollments ?? []).map((e) =>
      toDto(buildEnrollmentFactsV3(e, asOf, config), countExcused),
    ),
  };
}
