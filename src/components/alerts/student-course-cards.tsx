import { BookOpen, CircleAlert } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import { EnrollmentStatus } from '@/db/enums';
import { formatVnDate } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { StudentCourseDto } from '@/modules/alerts/services/student-profile.service';
import type {
  AttendanceThresholdDto,
  CourseSnapshotDto,
} from '@/modules/rule-engine/services/student-snapshot.service';

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
const fmt = (n: number) => n.toLocaleString('vi-VN');

function attendanceState(
  attendance: CourseSnapshotDto['attendance'],
  threshold: AttendanceThresholdDto | null,
) {
  const rate = pct(attendance.absent, attendance.total);
  const limit = threshold?.percent ?? null;
  return { rate, limit, over: limit !== null && rate > limit };
}

/** Gợi ý hành động của 1 học phần — tông dịu, hướng giải pháp (docs/rules/07). */
function NextStep({ children }: { children: string }) {
  return (
    <p className="rounded-md bg-primary-soft px-3 py-2 text-sm">
      <span className="font-semibold text-accent-strong">Việc nên làm:</span> {children}
    </p>
  );
}

/**
 * Thanh tỷ lệ vắng so với vạch ngưỡng của luật đang áp dụng (không ghi cứng — docs/rules/02).
 * Thang thanh = 2 × ngưỡng để vạch nằm giữa, dễ thấy còn cách bao xa.
 */
function AttendanceBar({
  attendance,
  threshold,
}: {
  attendance: CourseSnapshotDto['attendance'];
  threshold: AttendanceThresholdDto | null;
}) {
  const { rate, limit, over } = attendanceState(attendance, threshold);
  const scale = limit ? limit * 2 : 100;
  const near = limit !== null && !over && rate >= limit * 0.75;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>
          Vắng <span className="font-medium tabular-nums">{attendance.absent}</span>/
          {attendance.total} buổi
        </span>
        <span
          className={cn(
            'font-semibold tabular-nums',
            over && 'text-amber-800 dark:text-amber-300',
            near && 'text-amber-700 dark:text-amber-400',
          )}
        >
          {fmt(rate)}%
        </span>
      </div>
      <div className="relative h-2.5 rounded-full bg-muted" aria-hidden>
        <div
          className={cn(
            'h-full rounded-full',
            over ? 'bg-amber-600' : near ? 'bg-amber-400' : 'bg-emerald-500',
          )}
          style={{ width: `${Math.min(100, (rate / scale) * 100)}%` }}
        />
        {limit !== null && (
          <div className="absolute -top-1 h-4.5 w-0.5 bg-foreground/70" style={{ left: '50%' }} />
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {limit !== null
          ? over
            ? `Đã vượt ${limit}%.`
            : `Vạch giữa là ${limit}%: vắng quá mức này sẽ không được dự thi.`
          : ''}{' '}
        Đã học {attendance.held} buổi.
      </p>
    </div>
  );
}

/** Bài đến hạn + truy cập của 1 học phần — số thật, lời văn trung tính. */
function CourseWork({ snapshot }: { snapshot: CourseSnapshotDto }) {
  const { lms, engagement } = snapshot;
  return (
    <div className="grid grid-cols-2 gap-2 text-sm">
      {lms.total > 0 && (
        <div className="rounded-md bg-muted/60 p-2">
          <p className="text-xs text-muted-foreground">Bài đến hạn</p>
          <p className="font-medium tabular-nums">
            Đã nộp {lms.submitted}/{lms.due}
          </p>
          {(lms.late > 0 || lms.missed > 0) && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
              <CircleAlert aria-hidden className="size-3.5" />
              {[
                lms.late > 0 ? `${lms.late} bài nộp trễ` : null,
                lms.missed > 0 ? `${lms.missed} bài chưa nộp` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>
      )}
      {engagement.resources > 0 && (
        <div className="rounded-md bg-muted/60 p-2">
          <p className="text-xs text-muted-foreground">Tài liệu đã mở</p>
          <p className="font-medium tabular-nums">
            {engagement.viewed}/{engagement.resources}
          </p>
          {engagement.lastLearningAt && (
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              học gần nhất {formatVnDate(engagement.lastLearningAt)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Trang sinh viên (docs/rules/07): mỗi học phần 1 thẻ — số liệu thật, lời văn trung tính. Cảnh báo
 * KHÔNG hiện ở đây (chỉ hiện sau khi Cố vấn học tập xác nhận, ở khối "Điều nên chú ý").
 */
export function StudentCourseCards({
  courses,
  threshold,
}: {
  courses: StudentCourseDto[];
  threshold: AttendanceThresholdDto | null;
}) {
  if (courses.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Chưa có dữ liệu học tập trong học kỳ này"
        description="Số liệu sẽ hiện ở đây sau khi nhà trường cập nhật điểm danh, bài tập và truy cập khóa học."
      />
    );
  }
  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {courses.map((c) => {
        const attendance = c.snapshot?.attendance;
        const overLimit = attendance ? attendanceState(attendance, threshold).over : false;
        return (
          <li key={c.courseId} className="flex flex-col gap-4 rounded-xl border bg-card p-4">
            <div>
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {c.courseName}
                {c.enrollmentStatus === EnrollmentStatus.WITHDRAWN && (
                  <Badge variant="outline">Đã rút</Badge>
                )}
                {overLimit && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-300">
                    Cần trao đổi
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {c.courseId}
                {c.credits ? ` · ${c.credits} tín chỉ` : ''}
              </p>
            </div>

            {attendance && attendance.held > 0 ? (
              <AttendanceBar attendance={attendance} threshold={threshold} />
            ) : (
              <p className="text-sm text-muted-foreground">Chưa có số liệu điểm danh.</p>
            )}
            {c.snapshot && <CourseWork snapshot={c.snapshot} />}
            {overLimit && (
              <div className="mt-auto border-t pt-3 text-sm">
                <NextStep>trao đổi với giảng viên và Cố vấn học tập về số buổi đã vắng.</NextStep>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
