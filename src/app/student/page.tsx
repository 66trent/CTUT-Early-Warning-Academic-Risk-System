import type { Metadata } from 'next';
import { Lightbulb, Mail } from 'lucide-react';
import { StudentCourseCards } from '@/components/alerts/student-course-cards';
import { StatCard } from '@/components/dashboard/dashboard-parts';
import { QuickGuide } from '@/components/quick-guide';
import { ReferenceOnlyNotice } from '@/components/domain/reference-only-notice';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UserRole } from '@/db/enums';
import { requireUser } from '@/lib/auth-server';
import { assertScope } from '@/lib/authz';
import { formatVnDate } from '@/lib/dates';
import { STUDENT_GUIDE } from '@/modules/alerts/guide-content';
import { SOURCE_LABELS } from '@/modules/alerts/services/alert-presentation';
import { listTermOptions, pickTerm } from '@/modules/alerts/services/alert-terms';
import { getStudentOverview } from '@/modules/alerts/services/student-profile.service';
import type { CourseSnapshotDto } from '@/modules/rule-engine/services/student-snapshot.service';

export const metadata: Metadata = { title: 'Tình hình học tập của bạn' };

/**
 * Trang sinh viên — khung tích cực, không dùng "cảnh báo"/"rủi ro" làm tiêu đề, không hiện điểm rủi
 * ro thô; chỉ hiện điều cần chú ý SAU KHI Cố vấn học tập xác nhận (docs/rules/06, 07).
 */
export default async function StudentHomePage() {
  const user = await requireUser([UserRole.STUDENT]);
  await assertScope(user, { studentId: user.userId, resourceType: 'Student' });
  const term = pickTerm(await listTermOptions());
  const overview = term ? await getStudentOverview(user.userId, term.termId) : null;
  const courses = overview?.profile.courses ?? [];
  const sum = (pick: (s: CourseSnapshotDto) => number) =>
    courses.reduce((n, c) => n + (c.snapshot ? pick(c.snapshot) : 0), 0);
  const focus = overview?.focus ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1>Tình hình học tập của bạn</h1>
        <p className="mt-1 text-muted-foreground">
          Xin chào {user.fullName}
          {term ? ` · ${term.termName}` : ''}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Học phần trong học kỳ" value={courses.length} tone="hero" />
        <StatCard
          label="Bài đến hạn đã nộp"
          value={sum((s) => s.lms.submitted)}
          suffix={`/ ${sum((s) => s.lms.due)}`}
        />
        <StatCard
          label="Tài liệu đã mở"
          value={sum((s) => s.engagement.viewed)}
          suffix={`/ ${sum((s) => s.engagement.resources)}`}
        />
      </div>

      {focus.length > 0 && (
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle>Việc nên làm</CardTitle>
            <CardDescription>
              Cố vấn học tập của bạn đã ghi nhận vài điểm nên cải thiện.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {focus.map((f, i) => (
              <div key={i} className="rounded-md border p-3 text-sm">
                <p className="font-medium">
                  {SOURCE_LABELS[f.source]} · {f.course}
                </p>
                <p className="mt-1 text-muted-foreground">{f.detail}</p>
                <p className="mt-2 flex gap-2">
                  <Lightbulb aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                  {f.suggestion}
                </p>
              </div>
            ))}
            <ReferenceOnlyNotice />
          </CardContent>
        </Card>
      )}
      {focus.length === 0 && overview?.resolved && (
        <p className="rounded-xl border bg-card px-4 py-3 text-sm shadow-sm">
          Cố vấn học tập đã cùng bạn trao đổi các điểm cần chú ý. Tiếp tục theo kế hoạch đã thống
          nhất nhé.
        </p>
      )}

      <QuickGuide guide={STUDENT_GUIDE} storageKey="ewars:guide:student" />

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Các học phần trong học kỳ</CardTitle>
          <CardDescription>
            {overview?.profile.data
              ? `Số liệu tính đến ngày ${formatVnDate(overview.profile.data.asOf)}.`
              : 'Số liệu cập nhật khi nhà trường có dữ liệu mới.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <StudentCourseCards courses={courses} threshold={overview?.profile.threshold ?? null} />
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Cần hỗ trợ?</CardTitle>
          <CardDescription>
            {overview?.advisor
              ? `Cố vấn học tập của bạn: ${overview.advisor.fullName}.`
              : 'Lớp của bạn chưa có Cố vấn học tập phụ trách, hãy liên hệ phòng Đào tạo.'}
          </CardDescription>
        </CardHeader>
        {overview?.advisor && (
          <CardContent>
            <Button asChild className="min-h-11">
              <a href={`mailto:${overview.advisor.email}`}>
                <Mail aria-hidden />
                Liên hệ Cố vấn học tập
              </a>
            </Button>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
