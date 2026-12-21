import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { DataStatus, EnrollmentStatus } from '@/db/enums';
import { formatVnDate } from '@/lib/dates';
import type { CourseSnapshotDto } from '@/modules/alerts/services/student-profile.service';
import type { CourseSnapshotV3Dto } from '@/modules/rule-engine/services/student-snapshot-v3.service';

/** Trạng thái dữ liệu không dùng được — ghi thay cho số liệu (docs/rules/00, tầng 1). */
const STATUS_NOTE: Partial<Record<DataStatus, string>> = {
  [DataStatus.MISSING]: 'Chưa có dữ liệu',
  [DataStatus.NOT_APPLICABLE]: 'Không áp dụng',
  [DataStatus.STALE]: 'Dữ liệu chưa cập nhật',
  [DataStatus.INVALID]: 'Dữ liệu lỗi, đang chờ kiểm tra',
};

const percent = (a: number, b: number) =>
  b > 0 ? `${(Math.round((a / b) * 1000) / 10).toLocaleString('vi-VN')}%` : '—';

function Note({ status }: { status: DataStatus }) {
  const note = STATUS_NOTE[status];
  return note ? <span className="block text-xs text-muted-foreground">{note}</span> : null;
}

function AttendanceCell({ a }: { a: CourseSnapshotV3Dto['attendance'] }) {
  if (a.held === 0) return <span className="text-muted-foreground">Chưa có buổi nào</span>;
  return (
    <>
      Vắng {a.absent}/{a.total} buổi ({percent(a.absent, a.total)})
      <span className="block text-xs text-muted-foreground">
        đã học {a.held} buổi{a.unexcused > 0 ? ` · không phép ${a.unexcused}` : ''}
      </span>
      {a.status !== DataStatus.AVAILABLE && <Note status={a.status} />}
    </>
  );
}

function LmsCell({ l }: { l: CourseSnapshotV3Dto['lms'] }) {
  if (l.total === 0) return <span className="text-muted-foreground">Chưa có bài</span>;
  return (
    <>
      Đã nộp {l.submitted}/{l.due} bài đến hạn
      <span className={l.missed > 0 ? 'block text-xs text-destructive' : 'block text-xs'}>
        {[
          l.missed > 0 ? `bỏ ${l.missed}` : null,
          l.late > 0 ? `trễ ${l.late}` : null,
          `cả kỳ ${l.total} bài`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      {l.status !== DataStatus.AVAILABLE && <Note status={l.status} />}
    </>
  );
}

function EngagementCell({ g }: { g: CourseSnapshotV3Dto['engagement'] }) {
  if (g.status === DataStatus.MISSING || g.status === DataStatus.NOT_APPLICABLE) {
    return <Note status={g.status} />;
  }
  return (
    <>
      {g.lastLearningAt ? `Học gần nhất ${formatVnDate(g.lastLearningAt)}` : 'Chưa học trên Moodle'}
      {g.resources > 0 && (
        <span className="block text-xs text-muted-foreground">
          đã mở {g.viewed}/{g.resources} tài liệu
        </span>
      )}
      {g.status !== DataStatus.AVAILABLE && <Note status={g.status} />}
    </>
  );
}

/**
 * Số liệu từng học phần ở học kỳ chạy lại (bộ luật 3): buổi, bài, truy cập — cùng phép tính với
 * luật, tính đến mốc dữ liệu của học kỳ (docs/rules/08 bản 3).
 */
export function CourseSnapshotV3Table({ courses }: { courses: CourseSnapshotDto[] }) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Học phần</TableHead>
            <TableHead>Điểm danh</TableHead>
            <TableHead>Bài trên Moodle</TableHead>
            <TableHead>Truy cập khóa học</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {courses.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="text-center text-muted-foreground">
                Chưa có dữ liệu học tập trong học kỳ này.
              </TableCell>
            </TableRow>
          )}
          {courses.map((c) => (
            <TableRow key={c.enrollmentId} className="even:bg-muted">
              <TableCell>
                <span className="font-medium">{c.courseName}</span>
                {c.enrollmentStatus === EnrollmentStatus.WITHDRAWN && (
                  <Badge variant="outline" className="ml-2">
                    Đã rút
                  </Badge>
                )}
                <span className="block text-xs text-muted-foreground">{c.courseId}</span>
              </TableCell>
              {c.v3 ? (
                <>
                  <TableCell className="tabular-nums">
                    <AttendanceCell a={c.v3.attendance} />
                  </TableCell>
                  <TableCell className="tabular-nums">
                    <LmsCell l={c.v3.lms} />
                  </TableCell>
                  <TableCell className="tabular-nums">
                    <EngagementCell g={c.v3.engagement} />
                  </TableCell>
                </>
              ) : (
                <TableCell colSpan={3} className="text-muted-foreground">
                  Chưa có dữ liệu theo buổi của học phần này.
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
