import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarPlus } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { MoodleActivityList } from '@/components/moodle/moodle-activity-list';
import { MoodleFlow } from '@/components/moodle/moodle-flow';
import { MoodleLive } from '@/components/moodle/moodle-live';
import { MoodleRuleCard } from '@/components/moodle/moodle-rule-card';
import { MoodleSectionsTable, SyncNowButton } from '@/components/moodle/moodle-sections-table';
import { MoodleTodo } from '@/components/moodle/moodle-todo';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UserRole } from '@/db/enums';
import { requireUser } from '@/lib/auth-server';
import { type RawSearchParams } from '@/lib/list-params';
import { cn } from '@/lib/utils';
import { MOODLE_RANGES } from '@/modules/data-import/moodle-presentation';
import { getImportFormOptions } from '@/modules/data-import/services/import-query.service';
import {
  getMoodleClientFromEnv,
  getMoodleConnection,
} from '@/modules/data-import/services/moodle-connection.service';
import {
  defaultRange,
  getMoodleFlow,
  getMoodlePulse,
  listMoodleActivity,
} from '@/modules/data-import/services/moodle-flow.service';
import {
  getMoodleOverview,
  type MoodleSectionDto,
} from '@/modules/data-import/services/moodle-overview.service';

export const metadata: Metadata = { title: 'Kết nối Moodle' };

const DESCRIPTION =
  'Điểm danh, bài nộp và truy cập khóa học trên Moodle tự vào hệ thống và thành cảnh báo sớm.';

type TermOption = Awaited<ReturnType<typeof getImportFormOptions>>['terms'][number];

function TermNav({ terms, current }: { terms: TermOption[]; current: string }) {
  if (terms.length < 2) return null;
  return (
    <nav aria-label="Chọn học kỳ" className="flex flex-wrap gap-2">
      {terms.map((t) => (
        <Link
          key={t.termId}
          href={`/admin/moodle?term=${t.termId}`}
          aria-current={t.termId === current ? 'page' : undefined}
          className={cn(
            'rounded-full border px-3 py-1 text-sm',
            t.termId === current
              ? 'border-primary bg-primary-soft text-primary'
              : 'bg-card hover:bg-muted',
          )}
        >
          {t.termName}
          {t.isCurrent ? ' (hiện tại)' : ''}
        </Link>
      ))}
    </nav>
  );
}

function totals(sections: readonly MoodleSectionDto[]) {
  const active = sections.filter((s) => s.mode !== 'OFF');
  return {
    sections: active.length,
    sessions: active.reduce((n, s) => n + (s.moodle?.sessions ?? 0), 0),
    activities: active.reduce((n, s) => n + (s.moodle?.activities ?? 0), 0),
  };
}

/**
 * Kết nối Moodle (thiết kế lại Phase 18b — docs/rules/07): luồng dữ liệu từ Moodle tới cảnh báo → vừa
 * diễn ra → quy tắc nhận lớp → việc cần xử lý → bảng lớp học phần.
 */
export default async function MoodlePage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  await requireUser([UserRole.ADMIN]);
  const params = await searchParams;
  const { terms } = await getImportFormOptions();
  const term =
    terms.find((t) => t.termId === params.term) ?? terms.find((t) => t.isCurrent) ?? terms[0];
  if (!term) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Kết nối Moodle" description={DESCRIPTION} />
        <Card className="shadow-sm">
          <CardContent>
            <EmptyState
              icon={CalendarPlus}
              title="Chưa có học kỳ đang mở"
              description="Lớp học phần trên Moodle được nhận theo học kỳ, hãy tạo học kỳ trước."
              action={{ href: '/admin/terms', label: 'Tạo học kỳ' }}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  const { termId, termName } = term;
  // Dấu "có gì mới" đọc TRƯỚC số liệu: thay đổi xảy ra giữa chừng vẫn được lần hỏi sau phát hiện.
  const pulse = await getMoodlePulse(termId);
  const range = MOODLE_RANGES.find((r) => r === params.range) ?? (await defaultRange(termId));
  const connection = await getMoodleConnection();
  const [overview, flow, activity] = await Promise.all([
    getMoodleOverview(termId, connection.ok ? getMoodleClientFromEnv() : null),
    getMoodleFlow(termId, range),
    listMoodleActivity(termId),
  ]);
  const moodle = totals(overview.sections);
  const reading = overview.sections.some((s) => s.mode === 'AUTO');
  const idleText = !connection.ok
    ? 'Hệ thống sẽ đọc tiếp khi có lại kết nối với Moodle.'
    : `${reading ? 'Hệ thống đang tự đọc, kiểm tra và nhập dữ liệu. ' : ''}Việc nào cần bạn quyết định sẽ hiện ở đây.`;

  const ruleCard = (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Nhận lớp tự động</CardTitle>
      </CardHeader>
      <CardContent>
        <MoodleRuleCard
          termId={termId}
          termName={termName}
          rule={overview.rule}
          categories={overview.categories}
          linkedCount={overview.sections.filter((s) => s.autoLinked).length}
          canEdit={connection.ok}
        />
      </CardContent>
    </Card>
  );

  return (
    <div className="flex flex-col gap-6">
      <MoodleLive termId={termId} pulse={pulse} />
      <PageHeader
        title="Kết nối Moodle"
        description={DESCRIPTION}
        action={moodle.sections > 0 && <SyncNowButton termId={termId} disabled={!connection.ok} />}
      />
      <TermNav terms={terms} current={termId} />
      <MoodleFlow
        connection={connection}
        flow={flow}
        moodle={moodle}
        rangeHref={`/admin/moodle?term=${termId}`}
      />
      {/* Chưa có lớp nào: việc đầu tiên là đặt quy tắc, đưa lên trước. */}
      {moodle.sections === 0 && ruleCard}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Vừa diễn ra</CardTitle>
          <CardDescription>
            Tự hiện dòng mới khi Moodle có thay đổi. Bấm vào 1 dòng để xem từng sinh viên.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MoodleActivityList items={activity} />
        </CardContent>
      </Card>
      {moodle.sections > 0 && ruleCard}
      <Card id="can-xu-ly" className="scroll-mt-20 shadow-sm">
        <CardHeader>
          <CardTitle>
            Cần xử lý{overview.todo.count > 0 ? ` (${overview.todo.count})` : ''}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <MoodleTodo
            termId={termId}
            todo={overview.todo}
            moodleUrl={connection.siteUrl}
            idleText={idleText}
          />
        </CardContent>
      </Card>
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Lớp học phần · {termName}</CardTitle>
          <CardDescription>
            Chọn nhiều lớp để đổi trạng thái hoặc đồng bộ lại 1 lần.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MoodleSectionsTable
            termId={termId}
            sections={overview.sections}
            connected={connection.ok}
          />
        </CardContent>
      </Card>
    </div>
  );
}
