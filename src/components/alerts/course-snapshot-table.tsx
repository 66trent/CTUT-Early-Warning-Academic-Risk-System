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
import type { StudentCourseDto } from '@/modules/alerts/services/student-profile.service';
import type { CourseSnapshotDto } from '@/modules/rule-engine/services/student-snapshot.service';
import { WithdrawToggle } from './withdraw-toggle';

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

function AttendanceCell({ a }: { a: CourseSnapshotDto['attendance'] }) {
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

function LmsCell({ l }: { l: CourseSnapshotDto['lms'] }) {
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

function EngagementCell({ g }: { g: CourseSnapshotDto['engagement'] }) {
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
 * Số liệu từng học phần của 1 sinh viên: buổi, bài, truy cập — cùng phép tính với luật, tính đến
 * mốc dữ liệu (docs/rules/08). `manageStudentId`: chỉ Admin, học kỳ chưa chốt — hiện nút đánh dấu
 * rút học phần.
 */
export function CourseSnapshotTable({
  courses,
  manageStudentId,
}: {
  courses: StudentCourseDto[];
  manageStudentId?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Học phần</TableHead>
            <TableHead>Điểm danh</TableHead>
            <TableHead>Bài trên Moodle</TableHead>
            <TableHead>Truy cập khóa học</TableHead>
            {manageStudentId && <TableHead>Đăng ký</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {courses.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={manageStudentId ? 5 : 4}
                className="text-center text-muted-foreground"
              >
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
              {c.snapshot ? (
                <>
                  <TableCell className="tabular-nums">
                    <AttendanceCell a={c.snapshot.attendance} />
                  </TableCell>
                  <TableCell className="tabular-nums">
                    <LmsCell l={c.snapshot.lms} />
                  </TableCell>
                  <TableCell className="tabular-nums">
                    <EngagementCell g={c.snapshot.engagement} />
                  </TableCell>
                </>
              ) : (
                <TableCell colSpan={3} className="text-muted-foreground">
                  Chưa có dữ liệu của học phần này.
                </TableCell>
              )}
              {manageStudentId && (
                <TableCell>
                  <WithdrawToggle
                    studentId={manageStudentId}
                    enrollmentId={c.enrollmentId}
                    courseLabel={c.courseId}
                    withdrawn={c.enrollmentStatus === EnrollmentStatus.WITHDRAWN}
                  />
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
