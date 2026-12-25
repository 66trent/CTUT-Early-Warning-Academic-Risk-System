'use client';

import { ArrowRight, ChevronRight, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { SeverityBadge } from '@/components/domain/severity-badge';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import type { Severity } from '@/db/enums';
import { formatVnDate, formatVnDateTime } from '@/lib/dates';
import { toast } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { getMoodleActivityAction } from '@/modules/data-import/actions/moodle.actions';
import { describeChanges, TRIGGER_LABELS } from '@/modules/data-import/moodle-presentation';
import type {
  ActivityStudentDto,
  MoodleActivityDetailDto,
} from '@/modules/data-import/services/moodle-activity.service';
import type {
  ActivityStatus,
  MoodleActivityDto,
} from '@/modules/data-import/services/moodle-flow.service';

const STATUS: Record<ActivityStatus, { label: string; className: string }> = {
  UNREACHABLE: {
    label: 'Chưa đọc được',
    className: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
  },
  ERROR: {
    label: 'Lỗi đọc',
    className: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
  },
  REJECTED: {
    label: 'Bị từ chối',
    className: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
  },
  WAITING: {
    label: 'Chờ xác nhận',
    className: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  },
  CHECKING: { label: 'Đang kiểm tra', className: 'bg-secondary text-secondary-foreground' },
  LOADING: { label: 'Đang nhập', className: 'bg-secondary text-secondary-foreground' },
  LOADED: { label: 'Đã nhập, chờ đánh giá', className: 'bg-secondary text-secondary-foreground' },
  EVALUATED: { label: 'Đã đánh giá', className: 'bg-primary-soft text-primary' },
  DISCARDED: { label: 'Đã hủy', className: 'bg-secondary text-muted-foreground' },
};

function summaryOf(a: MoodleActivityDto): string {
  if (a.status === 'UNREACHABLE') return a.error ?? 'Moodle không trả lời.';
  if (a.error) return a.error;
  if (!a.changes) return 'Dữ liệu lớp học phần';
  return a.changes.first ? 'Lần đầu nhận dữ liệu của lớp' : describeChanges(a.changes);
}

function resultOf(a: MoodleActivityDto): string | null {
  if (!a.evaluation) return null;
  const { created, raised } = a.evaluation;
  const parts = [
    created > 0 ? `${created} cảnh báo mới` : '',
    raised > 0 ? `${raised} cảnh báo tăng mức` : '',
  ].filter(Boolean);
  return parts.join(', ') || 'Không có cảnh báo mới hoặc tăng mức';
}

const reasonOf = (a: MoodleActivityDto): string =>
  a.trigger === 'EVENT' && !a.fromEvent
    ? 'Đọc sau khi bật đồng bộ hoặc đọc bù'
    : TRIGGER_LABELS[a.trigger];

const MARK_LABELS: Record<string, string> = {
  P: 'Có mặt',
  L: 'Đi trễ',
  E: 'Vắng có phép',
  A: 'Vắng không phép',
};
const markText = (v: string | null) => (v === null ? 'Chưa điểm danh' : (MARK_LABELS[v] ?? v));

/** 1 câu cho 1 thay đổi: dữ liệu gì, trước → sau. */
function itemText(item: ActivityStudentDto['items'][number]): {
  label: string;
  before: string;
  after: string;
} {
  switch (item.kind) {
    case 'ATTENDANCE':
      return {
        label: `Buổi ${item.target ? formatVnDateTime(item.target) : ''}`,
        before: markText(item.before),
        after: markText(item.after),
      };
    case 'GRADE':
      return {
        label: `Điểm ${item.target}`,
        before: item.before?.replace('.', ',') ?? 'chưa có',
        after: item.after?.replace('.', ',') ?? 'chưa có',
      };
    default:
      return {
        label: `${item.kind === 'ATTEMPT' ? 'Làm' : 'Nộp'} ${item.target}`,
        before: item.before ? formatVnDateTime(item.before) : 'chưa nộp',
        after: item.after ? formatVnDateTime(item.after) : 'đang làm',
      };
  }
}

const Level = ({ severity }: { severity: Severity | null }) =>
  severity ? (
    <SeverityBadge severity={severity} />
  ) : (
    <span className="text-muted-foreground">Không có dấu hiệu</span>
  );

function StudentChange({
  student,
  evaluated,
}: {
  student: ActivityStudentDto;
  evaluated: boolean;
}) {
  return (
    <li className="flex flex-col gap-2 border-b py-3 last:border-b-0">
      <div>
        <span className="font-medium">{student.fullName}</span>
        <span className="ml-2 text-sm text-muted-foreground tabular-nums">
          {student.studentId}
          {student.classId ? ` · ${student.classId}` : ''}
        </span>
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {student.items.map((item, i) => {
          const t = itemText(item);
          return (
            <li key={i} className="flex flex-wrap items-center gap-x-2">
              <span className="text-muted-foreground">{t.label}:</span>
              <span>{t.before}</span>
              <ArrowRight className="size-3.5 text-muted-foreground" aria-label="thành" />
              <span className="font-medium">{t.after}</span>
            </li>
          );
        })}
      </ul>
      {student.signals.map((s) => (
        <div key={s.ruleCode} className="flex flex-col gap-1 rounded-md bg-muted p-2 text-sm">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{s.ruleName}:</span>
            <Level severity={s.before} />
            <ArrowRight className="size-3.5 text-muted-foreground" aria-label="thành" />
            <Level severity={s.after} />
          </span>
          <span className="text-muted-foreground">
            {s.after ? s.reason : `Hết dấu hiệu (trước đó: ${s.reason})`}
          </span>
        </div>
      ))}
      {evaluated && student.signals.length === 0 && (
        <span className="text-sm text-muted-foreground">Mức dấu hiệu không đổi.</span>
      )}
    </li>
  );
}

function DetailBody({ detail }: { detail: MoodleActivityDetailDto }) {
  const { evaluation } = detail;
  return (
    <div className="flex flex-col gap-3 px-4 pb-6">
      {detail.changes && (
        <p>
          {detail.changes.first ? 'Lần đầu nhận dữ liệu của lớp.' : describeChanges(detail.changes)}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        {evaluation
          ? `Dấu hiệu tính đến ${formatVnDate(evaluation.asOf)}${
              evaluation.previousAsOf
                ? `, so với lần đánh giá trước (tính đến ${formatVnDate(evaluation.previousAsOf)})`
                : ', đây là lần đánh giá đầu tiên'
            }.`
          : 'Chưa có lần đánh giá nào sau khi nhập dữ liệu này.'}
      </p>
      {detail.students.length > 0 ? (
        <ul className="flex flex-col">
          {detail.students.map((s) => (
            <StudentChange key={s.studentId} student={s} evaluated={evaluation !== null} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Lần này không có thay đổi về điểm danh, bài nộp hay điểm của từng sinh viên.
        </p>
      )}
      {detail.hiddenItems > 0 && (
        <p className="text-sm text-muted-foreground">
          Còn {detail.hiddenItems} thay đổi khác không liệt kê ở đây.
        </p>
      )}
    </div>
  );
}

/** "Vừa diễn ra": 1 dòng / lớp có thay đổi; bấm vào thấy từng sinh viên. */
export function MoodleActivityList({
  items,
  showSection = true,
}: {
  items: MoodleActivityDto[];
  showSection?: boolean;
}) {
  const [open, setOpen] = useState<MoodleActivityDto | null>(null);
  const [detail, setDetail] = useState<MoodleActivityDetailDto | null>(null);

  const show = async (a: MoodleActivityDto) => {
    if (!a.sectionCode) return;
    setOpen(a);
    setDetail(null);
    const result = await getMoodleActivityAction({ runId: a.runId, sectionCode: a.sectionCode });
    if (result.ok) setDetail(result.data);
    else {
      toast.error(result.message);
      setOpen(null);
    }
  };

  if (items.length === 0) {
    return (
      <EmptyState
        title="Chưa có thay đổi nào"
        description="Khi giảng viên điểm danh hoặc sinh viên nộp bài trên Moodle, thay đổi sẽ tự hiện ở đây."
      />
    );
  }
  return (
    <>
      <ul className="flex flex-col divide-y">
        {items.map((a) => {
          const status = STATUS[a.status];
          const result = resultOf(a);
          const clickable = a.sectionCode !== null && a.changes !== null;
          const title =
            a.status === 'UNREACHABLE' ? `${a.sections} lớp học phần` : (a.courseName ?? '');
          return (
            <li key={a.id}>
              <button
                type="button"
                disabled={!clickable}
                onClick={() => void show(a)}
                className={cn(
                  'flex w-full flex-wrap items-start gap-x-3 gap-y-1 rounded-md px-2 py-3 text-left sm:flex-nowrap',
                  clickable && 'hover:bg-primary-soft',
                )}
              >
                <span className="flex-1 text-sm text-muted-foreground tabular-nums sm:w-28 sm:flex-none">
                  {formatVnDateTime(a.at)}
                </span>
                <span className="order-last flex min-w-0 basis-full flex-col gap-0.5 sm:order-none sm:flex-1 sm:basis-0">
                  {showSection && (
                    <span className="font-medium">
                      {title}
                      {a.sectionCode && (
                        <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
                          {a.sectionCode}
                        </span>
                      )}
                    </span>
                  )}
                  <span>{summaryOf(a)}</span>
                  <span className="text-sm text-muted-foreground">
                    {reasonOf(a)}
                    {result ? ` · ${result}` : ''}
                  </span>
                </span>
                <Badge
                  variant="unstyled"
                  className={cn('shrink-0 border-transparent', status.className)}
                >
                  {status.label}
                </Badge>
                <ChevronRight
                  aria-hidden
                  className={cn('mt-0.5 size-4 shrink-0', clickable ? '' : 'invisible')}
                />
              </button>
            </li>
          );
        })}
      </ul>
      <Sheet open={open !== null} onOpenChange={(v) => !v && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{open?.courseName ?? 'Chi tiết thay đổi'}</SheetTitle>
            <SheetDescription>
              {open ? `${open.sectionCode ?? ''} · ${formatVnDateTime(open.at)}` : ''}
            </SheetDescription>
          </SheetHeader>
          {detail ? (
            <DetailBody detail={detail} />
          ) : (
            <Loader2 className="mx-auto size-5 animate-spin" aria-label="Đang tải" />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
