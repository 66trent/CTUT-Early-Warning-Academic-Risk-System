import { type EvaluationDataWarning } from '@/db/entities/evaluation-run.entity';
import { DAY_MS } from './helpers';
import { type RiskScoreConfig } from './config';
import { classActiveSessions, isSessionOf } from './section';
import { type SectionFacts } from './types';

/**
 * Kiểm tra chất lượng dữ liệu theo lớp học phần tại asOf (docs/rules/08) — báo Admin /
 * giảng viên, KHÔNG cảnh báo sinh viên. Chỉ các mục có định nghĩa rõ; "nhiều buổi liền cả lớp có
 * mặt" và "nhiều buổi điểm danh cùng lúc" chờ ngưỡng ở Phase 19 (người dùng chốt 2026-12-20). Ký hiệu
 * lạ, em có nhật ký mà không có điểm danh, nhiều hạn nhóm: báo ở lệnh ghép 4 file. Hàm thuần.
 */
export function sectionQuality(
  section: SectionFacts,
  config: RiskScoreConfig,
): EvaluationDataWarning[] {
  const { input, sessions, asOf } = section;
  const base = { courseId: input.courseId, sectionCode: input.sectionCode };
  const out: EvaluationDataWarning[] = [];
  const add = (code: string, count: number, message: string) => {
    // Thông điệp viết hoa đầu câu; giao diện tự ghi mã lớp học phần phía trước.
    if (count > 0)
      out.push({
        ...base,
        code,
        count,
        message: message.charAt(0).toUpperCase() + message.slice(1),
      });
  };

  const held = sessions.filter((s) => s.state !== 'UPCOMING');
  const untaken = held.filter((s) => s.state === 'UNTAKEN').length;
  const suspect = held.filter((s) => s.state === 'SUSPECT').length;
  add(
    'SESSION_UNTAKEN',
    untaken,
    `${untaken} buổi đã học quá ${config.attendance.takeGraceHours} giờ chưa điểm danh.`,
  );
  add(
    'SESSION_SUSPECT',
    suspect,
    `${suspect} buổi đã điểm danh mà không sinh viên nào có mặt — không tính là vắng, vẫn nằm trong tổng số buổi.`,
  );
  const pastGrace = held.filter((s) => s.pastGrace);
  const broken = pastGrace.filter((s) => s.state === 'UNTAKEN' || s.state === 'SUSPECT').length;
  if (
    pastGrace.length > 0 &&
    broken * 100 > config.attendance.maxUntakenPercent * pastGrace.length
  ) {
    add(
      'ATTENDANCE_STALE',
      broken,
      `điểm danh tạm không dùng được (${broken}/${pastGrace.length} buổi bỏ sót hoặc nghi lỗi).`,
    );
  }

  const usable = held.filter((s) => s.state !== 'SUSPECT');
  const idle = usable.length - classActiveSessions(usable, section.classLearningDays).length;
  add(
    'CLASS_NO_LEARNING',
    idle,
    `${idle} buổi cả lớp không có thao tác học trên Moodle tới buổi kế tiếp — không tính cho nhóm truy cập.`,
  );

  const planned = input.coverage?.plannedActivityCount ?? input.activities.length;
  if (planned < config.lms.minDueActivities) {
    add(
      'FEW_ACTIVITIES',
      Math.max(planned, 1),
      `chỉ có ${planned} bài cả học kỳ — nhóm bài không áp dụng.`,
    );
  }
  const week2End = input.termStart.getTime() + 14 * DAY_MS;
  const grew = sessions.filter(
    (s) => s.session.sourceCreatedAt && s.session.sourceCreatedAt.getTime() >= week2End,
  ).length;
  add('SCHEDULE_GREW', grew, `${grew} buổi được tạo sau tuần 2 (lịch không tạo đủ từ đầu kỳ).`);

  const uneven = input.members.filter((m) => {
    const mine = sessions.filter((s) => isSessionOf(s.session, m.groupIds, m.enrolledAt));
    return new Set(mine.map((s) => s.session.durationMinutes)).size > 1;
  }).length;
  add(
    'UNEVEN_DURATION',
    uneven,
    `${uneven} sinh viên có các buổi dài không đều — vắng đếm theo buổi lệch với số giờ.`,
  );

  add(
    'ACTIVITY_SUSPECT',
    section.suspectActivities.size,
    `${section.suspectActivities.size} bài đã đến hạn mà không sinh viên nào nộp (bài chấm giấy / không dùng?) — đã loại khỏi phép đếm.`,
  );
  const noDue = input.activities.filter(
    (a) => !a.dueAt && (a.addedAt ?? input.termStart) <= asOf,
  ).length;
  add('NO_DUE_DATE', noDue, `${noDue} bài không có hạn nộp.`);
  const q = input.quality;
  add(
    'GRADE_TIME_UNKNOWN',
    q.gradeTimeUnknown,
    `${q.gradeTimeUnknown} điểm không xác định được lúc chấm — không dùng.`,
  );
  add(
    'OVERRIDE_TIME_UNKNOWN',
    q.overrideTimeUnknown,
    `${q.overrideTimeUnknown} hạn riêng / gia hạn không có lúc cấp — coi như đặt trước hạn chung.`,
  );
  add(
    'MAX_SCORE_MISSING',
    q.maxScoreMissing,
    `${q.maxScoreMissing} điểm thiếu điểm tối đa — không dùng.`,
  );
  return out;
}
