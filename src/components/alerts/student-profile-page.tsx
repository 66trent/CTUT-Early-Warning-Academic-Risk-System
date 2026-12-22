import { notFound } from 'next/navigation';
import { PageBreadcrumbs } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { listTermOptions, pickTerm } from '@/modules/alerts/services/alert-terms';
import { getStudentProfile } from '@/modules/alerts/services/student-profile.service';
import { getStudentInsights } from '@/modules/alerts/services/student-insights.service';
import { formatVnDate } from '@/lib/dates';
import { CourseSnapshotTable } from './course-snapshot-table';
import { StudentInsightsPanel } from './student-insights';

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
  const profile = term ? await getStudentProfile(studentId, term.termId) : null;
  if (!profile || !term) notFound();
  const insights = await getStudentInsights(profile);
  const { data } = profile;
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
      <StudentInsightsPanel insights={insights} threshold={profile.threshold} />
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Học tập theo học phần · {profile.termName}</CardTitle>
          <CardDescription>
            {data
              ? `Số liệu tính đến ${data.week ? `hết tuần ${data.week} (${formatVnDate(data.asOf)})` : `ngày ${formatVnDate(data.asOf)}`}, cùng cách tính với luật cảnh báo.`
              : 'Chưa có số liệu của học kỳ.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CourseSnapshotTable
            courses={profile.courses}
            manageStudentId={
              manageEnrollments && !profile.termClosed ? profile.studentId : undefined
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
