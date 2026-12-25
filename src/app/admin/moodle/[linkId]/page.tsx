import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import { z } from 'zod';
import { CourseInfoDialog } from '@/components/moodle/course-info-dialog';
import { MoodleActivityList } from '@/components/moodle/moodle-activity-list';
import { MoodleLive } from '@/components/moodle/moodle-live';
import { SyncNowButton } from '@/components/moodle/moodle-sections-table';
import { MODE_LABELS, SectionStateBadge, VerdictBadge } from '@/components/moodle/section-badges';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { UserRole } from '@/db/enums';
import { requireUser } from '@/lib/auth-server';
import { formatVnDate, formatVnDateTime } from '@/lib/dates';
import {
  getMoodleClientFromEnv,
  getMoodleConnection,
} from '@/modules/data-import/services/moodle-connection.service';
import {
  getMoodlePulse,
  listMoodleActivity,
} from '@/modules/data-import/services/moodle-flow.service';
import {
  getMoodleSectionDetail,
  type MoodleSectionDetailDto,
} from '@/modules/data-import/services/moodle-overview.service';

export const metadata: Metadata = { title: 'Lớp học phần trên Moodle' };

const MARK_LABELS: Record<string, string> = {
  P: 'Có mặt',
  L: 'Đi trễ',
  E: 'Vắng có phép',
  A: 'Vắng không phép',
};

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function CompareTable({ section }: { section: MoodleSectionDetailDto['section'] }) {
  const { moodle, ewars, unknownStudents, leftStudents, removedActivities } = section;
  const rows = [
    {
      label: 'Sinh viên',
      field: 'students' as const,
      note: [
        unknownStudents > 0 ? `${unknownStudents} em trên Moodle chưa có hồ sơ` : '',
        leftStudents > 0 ? `${leftStudents} em đã rời khóa trên Moodle` : '',
      ],
    },
    { label: 'Buổi học', field: 'sessions' as const, note: [] },
    {
      label: 'Bài tập, trắc nghiệm',
      field: 'activities' as const,
      note: [removedActivities > 0 ? `${removedActivities} bài đã xóa trên Moodle` : ''],
    },
  ];
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Dữ liệu</TableHead>
            <TableHead>Moodle</TableHead>
            <TableHead>Hệ thống</TableHead>
            <TableHead>Ghi chú</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.field}>
              <TableCell className="font-medium">{r.label}</TableCell>
              <TableCell className="tabular-nums">{moodle?.[r.field] ?? '—'}</TableCell>
              <TableCell className="tabular-nums">{ewars?.[r.field] ?? '—'}</TableCell>
              <TableCell className="whitespace-normal text-muted-foreground">
                {r.note.filter(Boolean).join(', ') || '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Chi tiết 1 lớp học phần (Phase 18b — docs/rules/07). */
export default async function MoodleSectionPage({
  params,
}: {
  params: Promise<{ linkId: string }>;
}) {
  await requireUser([UserRole.ADMIN]);
  const { linkId } = await params;
  if (!z.uuid().safeParse(linkId).success) notFound();
  const connection = await getMoodleConnection();
  const detail = await getMoodleSectionDetail(
    linkId,
    connection.ok ? getMoodleClientFromEnv() : null,
  );
  if (!detail) notFound();
  const { section, termId, termName, closed } = detail;
  const [pulse, activity] = await Promise.all([
    getMoodlePulse(termId),
    listMoodleActivity(termId, { linkId, limit: 30 }),
  ]);
  const active = section.mode !== 'OFF';
  const checkedLater = (section.lastCheckedAt ?? '') > (section.lastSyncAt ?? '');

  return (
    <div className="flex flex-col gap-6">
      <MoodleLive termId={termId} pulse={pulse} />
      <PageHeader
        breadcrumbs={[
          { label: 'Kết nối Moodle', href: `/admin/moodle?term=${termId}` },
          { label: section.sectionCode },
        ]}
        title={section.courseName}
        description={`Lớp học phần ${section.sectionCode} · ${termName}${section.category ? ` · Danh mục Moodle: ${section.category}` : ''}`}
        action={
          <div className="flex flex-wrap gap-2">
            {connection.siteUrl && (
              <Button asChild size="sm" variant="outline">
                <a
                  href={`${connection.siteUrl}/course/view.php?id=${section.moodleCourseId}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink aria-hidden />
                  Mở trên Moodle
                </a>
              </Button>
            )}
            {!closed && <CourseInfoDialog termId={termId} section={section} />}
            {!closed && active && (
              <SyncNowButton termId={termId} linkIds={[linkId]} disabled={!connection.ok} />
            )}
          </div>
        }
      />

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Đối chiếu với Moodle
            {section.verdict && <VerdictBadge verdict={section.verdict} />}
          </CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-2">
            <SectionStateBadge state={section.state} />
            {active && <span>{MODE_LABELS[section.mode]}</span>}
            <span>
              {section.lastSyncAt
                ? `Đọc đầy đủ lúc ${formatVnDateTime(section.lastSyncAt)}`
                : 'Chưa đọc lần nào'}
              {checkedLater && section.lastCheckedAt
                ? `, dò thay đổi lúc ${formatVnDateTime(section.lastCheckedAt)}`
                : ''}
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {section.lastError && <p className="text-destructive">{section.lastError}</p>}
          <CompareTable section={section} />
        </CardContent>
      </Card>

      <Section title="Lịch sử thay đổi" description="Bấm vào 1 dòng để xem từng sinh viên.">
        <MoodleActivityList items={activity} showSection={false} />
      </Section>

      {detail.symbols.length > 0 && (
        <Section title="Ký hiệu điểm danh đang dùng">
          <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {detail.symbols.map((s) => (
              <li key={s.acronym}>
                <strong className="font-medium">{s.acronym}</strong>
                {s.description ? ` (${s.description})` : ''}: {MARK_LABELS[s.mark] ?? s.mark}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {detail.unknownStudents.length > 0 && (
        <Section
          title={`${section.unknownStudents} sinh viên trên Moodle chưa có hồ sơ`}
          description="Đang được bỏ qua. Nhập danh sách sinh viên của các em, lần đọc sau hệ thống tự nhận."
        >
          <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {detail.unknownStudents.map((u, i) => (
              <li key={i} className="tabular-nums">
                {u.idnumber ?? 'Chưa ghi mã số'}
                <span className="text-muted-foreground"> · {u.email ?? 'không có email'}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {detail.leftStudents.length > 0 && (
        <Section
          title={`${detail.leftStudents.length} sinh viên đã rời khóa trên Moodle`}
          description="Hệ thống không tự xóa dữ liệu. Nếu em đã rút học phần, đánh dấu Rút học phần ở hồ sơ sinh viên để không bị cảnh báo oan."
        >
          <ul className="flex flex-col gap-1">
            {detail.leftStudents.map((s) => (
              <li key={s.studentId} className="tabular-nums">
                <a className="text-primary hover:underline" href={`/admin/students/${s.studentId}`}>
                  {s.studentId}
                </a>
                <span className="text-muted-foreground">
                  {' '}
                  · phát hiện {formatVnDate(s.detectedAt)}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {detail.removedActivities.length > 0 && (
        <Section
          title={`${detail.removedActivities.length} bài đã xóa trên Moodle`}
          description="Bài vẫn còn trong hệ thống và vẫn được tính khi đánh giá."
        >
          <ul className="flex flex-col gap-1">
            {detail.removedActivities.map((a) => (
              <li key={`${a.kind}-${a.name}-${a.detectedAt}`}>
                {a.kind === 'QUIZ' ? 'Trắc nghiệm' : 'Bài nộp'}: {a.name}
                <span className="text-muted-foreground">
                  {' '}
                  · phát hiện {formatVnDate(a.detectedAt)}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
