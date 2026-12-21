import { notFound } from 'next/navigation';
import { PageBreadcrumbs } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { listTermOptions, pickTerm } from '@/modules/alerts/services/alert-terms';
import { getStudentProfile } from '@/modules/alerts/services/student-profile.service';
import { getStudentInsights } from '@/modules/alerts/services/student-insights.service';
import { formatVnDate } from '@/lib/dates';
import { StudentInsightsPanel } from './student-insights';
import { CourseSnapshotV3Table } from './student-profile-v3-view';
import { CourseSnapshotTable } from './student-profile-view';
import { TermFilter } from './term-filter';

/** Hồ sơ học tập theo học phần — trang dùng chung; GỌI SAU assertScope ở trang. */
export async function StudentProfilePage({
  studentId,
  requestedTerm,
  backHref,
  backLabel,
  manageEnrollments = false,
}: {
  studentId: string;
  requestedTerm?: string;
  backHref: string;
  backLabel: string;
  /** Admin: đánh dấu rút học phần (chỉ khi học kỳ chưa chốt). */
  manageEnrollments?: boolean;
}) {
  const terms = await listTermOptions();
  const term = pickTerm(terms, requestedTerm);
  const [profile, insights] = term
    ? await Promise.all([
        getStudentProfile(studentId, term.termId),
        getStudentInsights(studentId, term.termId),
      ])
    : [null, null];
  if (!profile || !term || !insights) notFound();
  return (
    <div className="flex flex-col gap-6">
      <div>
        <PageBreadcrumbs
          items={[{ label: backLabel, href: backHref }, { label: profile.fullName }]}
        />
        <h1 className="mt-2">
          {profile.fullName} · {profile.studentId}
        </h1>
        <p className="mt-1 text-muted-foreground">Lớp {profile.classId}</p>
      </div>
      <TermFilter terms={terms} value={term.termId} />
      <StudentInsightsPanel insights={insights} sessionBased={profile.replay !== null} />
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Học tập theo học phần · {profile.termName}</CardTitle>
          <CardDescription>
            {profile.replay
              ? `Số liệu tính đến hết tuần ${profile.replay.week} (${formatVnDate(profile.replay.asOf)}), cùng cách tính với luật cảnh báo.`
              : 'Số liệu điểm danh lấy theo ngày chốt gần nhất.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {profile.replay ? (
            <CourseSnapshotV3Table courses={profile.courses} />
          ) : (
            <CourseSnapshotTable
              courses={profile.courses}
              manageStudentId={
                manageEnrollments && !profile.termClosed ? profile.studentId : undefined
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
