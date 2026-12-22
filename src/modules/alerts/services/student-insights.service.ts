import { getDataSource } from '@/db/data-source';
import {
  type AlertStatus,
  type InterventionType,
  OPEN_ALERT_STATUSES,
  type Severity,
  SEVERITY_ORDER,
} from '@/db/enums';
import { SIGNAL_SOURCES, type SignalSource, sourceOf } from './alert-presentation';
import { type StudentProfileDto } from './student-profile.service';

/**
 * Phần "nhìn nhanh" của hồ sơ sinh viên (Cố vấn học tập, Admin — docs/rules/07): mức theo nguồn,
 * diễn biến tỷ lệ vắng theo buổi, dòng thời gian. GỌI SAU assertScope ở trang.
 */

export interface AttendanceSeriesDto {
  courseId: string;
  courseName: string;
  /** Tỷ lệ vắng cộng dồn (%) sau từng buổi — cùng cách tính với ATT-01. */
  points: { date: string; rate: number }[];
}

export type TimelineEventDto =
  | { kind: 'ALERT_DETECTED'; at: string; severity: Severity }
  | { kind: 'ALERT_STATUS'; at: string; toStatus: AlertStatus }
  | { kind: 'INTERVENTION'; at: string; interventionType: InterventionType; followUp: boolean }
  | { kind: 'ABSENCE'; at: string; courseName: string; excused: boolean };

export interface StudentInsightsDto {
  /** Mức nặng nhất theo nguồn trong dấu hiệu hiện tại của cảnh báo chưa đóng (null = không có). */
  sources: { source: SignalSource; severity: Severity | null }[];
  attendance: AttendanceSeriesDto[];
  timeline: TimelineEventDto[];
}

const TIMELINE_LIMIT = 30;
const rank = (s: Severity | null) => (s ? SEVERITY_ORDER.indexOf(s) : -1);
const iso = (d: Date | string) => new Date(d).toISOString();

async function sourceLevels(studentId: string, termId: string) {
  const rows = await (
    await getDataSource()
  ).query<{ rule_code: string; severity: Severity }[]>(
    `SELECT t.rule_code, t.severity FROM alerts a
     JOIN rule_triggers t ON t.id = ANY(a.current_trigger_ids)
     WHERE a.student_id = $1 AND a.term_id = $2 AND a.status = ANY($3)`,
    [studentId, termId, OPEN_ALERT_STATUSES],
  );
  return SIGNAL_SOURCES.map((source) => ({
    source,
    severity: rows
      .filter((r) => sourceOf(r.rule_code) === source)
      .reduce<Severity | null>((w, r) => (rank(r.severity) > rank(w) ? r.severity : w), null),
  }));
}

/**
 * Dòng thời gian (người dùng chốt 2026-10-19): cảnh báo (phát hiện, đổi trạng thái), can thiệp
 * (CHỈ loại — không có nội dung, docs/rules/04) và các buổi vắng. Mới nhất trước.
 */
async function timeline(profile: StudentProfileDto): Promise<TimelineEventDto[]> {
  const ds = await getDataSource();
  const key = [profile.studentId, profile.termId];
  const [alerts, history, interventions] = await Promise.all([
    ds.query<{ first_detected_at: Date; severity: Severity }[]>(
      `SELECT first_detected_at, severity FROM alerts WHERE student_id = $1 AND term_id = $2`,
      key,
    ),
    ds.query<{ changed_at: Date; to_status: AlertStatus }[]>(
      `SELECT h.changed_at, h.to_status FROM alert_state_history h
       JOIN alerts a ON a.alert_id = h.alert_id
       WHERE a.student_id = $1 AND a.term_id = $2 AND h.from_status IS NOT NULL`,
      key,
    ),
    ds.query<{ performed_at: Date; type: InterventionType; status: string }[]>(
      `SELECT i.performed_at, i.type, i.status FROM interventions i
       JOIN alerts a ON a.alert_id = i.alert_id WHERE a.student_id = $1 AND a.term_id = $2`,
      key,
    ),
  ]);
  const events: TimelineEventDto[] = [
    ...alerts.map((a): TimelineEventDto => ({
      kind: 'ALERT_DETECTED',
      at: iso(a.first_detected_at),
      severity: a.severity,
    })),
    ...history.map((h): TimelineEventDto => ({
      kind: 'ALERT_STATUS',
      at: iso(h.changed_at),
      toStatus: h.to_status,
    })),
    ...interventions.map((i): TimelineEventDto => ({
      kind: 'INTERVENTION',
      at: iso(i.performed_at),
      interventionType: i.type,
      followUp: i.status === 'FOLLOW_UP',
    })),
    ...profile.courses.flatMap((c) =>
      (c.snapshot?.attendance.absences ?? []).map((a): TimelineEventDto => ({
        kind: 'ABSENCE',
        at: a.date,
        courseName: c.courseName,
        excused: a.excused,
      })),
    ),
  ];
  return events.sort((a, b) => b.at.localeCompare(a.at)).slice(0, TIMELINE_LIMIT);
}

export async function getStudentInsights(profile: StudentProfileDto): Promise<StudentInsightsDto> {
  const [sources, events] = await Promise.all([
    sourceLevels(profile.studentId, profile.termId),
    timeline(profile),
  ]);
  return {
    sources,
    attendance: profile.courses.flatMap((c) =>
      c.snapshot && c.snapshot.attendance.points.length > 0
        ? [
            {
              courseId: c.courseId,
              courseName: c.courseName,
              points: c.snapshot.attendance.points,
            },
          ]
        : [],
    ),
    timeline: events,
  };
}
