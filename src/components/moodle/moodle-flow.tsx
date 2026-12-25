import {
  ArrowRight,
  BellRing,
  CircleAlert,
  CircleCheck,
  ClipboardCheck,
  Database,
  ExternalLink,
  type LucideIcon,
  School,
  ShieldCheck,
  Timer,
  TriangleAlert,
} from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { formatVnDate, formatVnDateTime } from '@/lib/dates';
import { cn } from '@/lib/utils';
import {
  formatDuration,
  MOODLE_RANGES,
  RANGE_LABELS,
} from '@/modules/data-import/moodle-presentation';
import type { MoodleConnectionDto } from '@/modules/data-import/services/moodle-connection.service';
import type { MoodleFlowDto, RuleSource } from '@/modules/data-import/services/moodle-flow.service';

/** Ít lần đo quá thì không nói "thường". */
const MIN_TYPICAL_SAMPLES = 5;

const number = (n: number) => n.toLocaleString('vi-VN');

/** Trạng thái kết nối: 1 dòng khi tốt; khi hỏng nói rõ hệ quả và hệ thống đang làm gì. */
export function ConnectionStatus({ connection }: { connection: MoodleConnectionDto }) {
  if (connection.ok) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-2 font-medium">
          <CircleCheck className="size-5 text-emerald-600" aria-hidden />
          Đang kết nối
        </span>
        <span className="text-muted-foreground">
          {connection.siteName} · Moodle {connection.release}
        </span>
        {connection.siteUrl && (
          <a
            href={connection.siteUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-primary hover:underline"
          >
            Mở Moodle
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2">
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
      <div className="flex flex-col gap-1">
        <span className="font-medium">
          {connection.configured ? 'Mất kết nối Moodle' : 'Chưa kết nối Moodle'}
          {connection.downSince ? ` từ ${formatVnDateTime(connection.downSince)}` : ''}
        </span>
        <span className="text-muted-foreground">
          {connection.configured
            ? `${connection.error ?? ''} Dữ liệu đã nhập vẫn dùng bình thường. Hệ thống thử lại mỗi 10 phút và tự đọc bù khi có lại kết nối.`
            : 'Người quản trị máy chủ cần khai báo địa chỉ Moodle và mã truy cập chỉ đọc, rồi khởi động lại hệ thống.'}
        </span>
        {connection.lastOkAt && (
          <span className="text-sm text-muted-foreground">
            Lần kết nối được gần nhất: {formatVnDateTime(connection.lastOkAt)}
          </span>
        )}
      </div>
    </div>
  );
}

interface Step {
  icon: LucideIcon;
  title: string;
  value: number;
  unit: string;
  note: string;
}

function flowSteps(
  flow: MoodleFlowDto,
  moodle: { sections: number; sessions: number; activities: number },
): Step[] {
  return [
    {
      icon: School,
      title: 'Moodle',
      value: moodle.sections,
      unit: 'lớp học phần',
      note: `${number(moodle.sessions)} buổi học, ${number(moodle.activities)} bài đang theo dõi`,
    },
    {
      icon: BellRing,
      title: 'Sự kiện',
      value: flow.events,
      unit: 'lần Moodle báo có thay đổi',
      note: flow.lastEventAt
        ? `${flow.eventReads > 0 ? `Gom thành ${number(flow.eventReads)} lần đọc, gần` : 'Gần'} nhất ${formatVnDateTime(flow.lastEventAt)}`
        : 'Hệ thống vẫn tự dò mỗi 10 phút',
    },
    {
      icon: ClipboardCheck,
      title: 'Kiểm tra',
      value: flow.checkedBatches,
      unit: 'đợt dữ liệu',
      note: flow.errorRows > 0 ? `${number(flow.errorRows)} dòng lỗi` : 'Không có dòng lỗi',
    },
    {
      icon: Database,
      title: 'Đã nhập',
      value: flow.loadedBatches,
      unit: 'đợt vào hệ thống',
      note: `${number(flow.loadedRows)} dòng hợp lệ`,
    },
    {
      icon: TriangleAlert,
      title: 'Cảnh báo',
      value: flow.alertsCreated,
      unit: 'cảnh báo mới',
      note: `Sau ${number(flow.evaluations)} lần đánh giá, ${number(flow.openAlerts)} đang mở`,
    },
  ];
}

const SOURCE_LABELS: Record<RuleSource, string> = {
  ATTENDANCE: 'Điểm danh từng buổi',
  ACTIVITY: 'Bài tập và trắc nghiệm',
  ACCESS: 'Truy cập khóa học',
  COMBINED: 'Kết hợp cả 3 nguồn',
};

export function MoodleFlow({
  connection,
  flow,
  moodle,
  rangeHref,
}: {
  connection: MoodleConnectionDto;
  flow: MoodleFlowDto;
  moodle: { sections: number; sessions: number; activities: number };
  /** Đường dẫn trang hiện tại, chưa có `range`. */
  rangeHref: string;
}) {
  const steps = flowSteps(flow, moodle);
  return (
    <Card
      className={cn('shadow-sm', !connection.ok && 'border-destructive/40')}
      aria-label="Luồng dữ liệu từ Moodle tới cảnh báo"
    >
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <ConnectionStatus connection={connection} />
        <nav aria-label="Khoảng thời gian" className="flex gap-1 text-sm">
          {MOODLE_RANGES.map((r) => (
            <Link
              key={r}
              href={`${rangeHref}&range=${r}`}
              scroll={false}
              aria-current={r === flow.range ? 'true' : undefined}
              className={cn(
                'rounded-md px-2.5 py-1',
                r === flow.range
                  ? 'bg-primary-soft font-medium text-primary'
                  : 'text-muted-foreground hover:bg-muted',
              )}
            >
              {RANGE_LABELS[r]}
            </Link>
          ))}
        </nav>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <ol className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((s, i) => (
            <li
              key={s.title}
              className="relative flex flex-col gap-1 border-l-2 border-primary/30 pl-3 lg:border-t-2 lg:border-l-0 lg:pt-3 lg:pl-0"
            >
              <span className="inline-flex items-center gap-2 text-sm font-medium">
                <s.icon className="size-4 text-primary" aria-hidden />
                {s.title}
              </span>
              {i < steps.length - 1 && (
                <ArrowRight
                  aria-hidden
                  className="absolute top-3 -right-5 hidden size-4 text-primary/60 lg:block"
                />
              )}
              <span className="text-2xl font-semibold text-foreground tabular-nums">
                {number(s.value)}
              </span>
              <span className="text-sm">{s.unit}</span>
              <span className="text-sm text-muted-foreground">{s.note}</span>
            </li>
          ))}
        </ol>

        {flow.reaction && (
          <p className="flex items-start gap-2 rounded-md bg-primary-soft px-3 py-2">
            <Timer className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <span>
              Từ lúc Moodle có thay đổi đến lúc đánh giá xong:
              {flow.reaction.samples >= MIN_TYPICAL_SAMPLES ? ' thường ' : ' '}
              <strong>{formatDuration(flow.reaction.medianSeconds)}</strong>
              <span className="text-muted-foreground">
                {' '}
                (đo {number(flow.reaction.samples)} lần {RANGE_LABELS[flow.range].toLowerCase()})
              </span>
            </span>
          </p>
        )}

        <div className="flex flex-col gap-2 border-t pt-4">
          <h3 className="text-sm font-medium">
            Dữ liệu Moodle dùng cho luật nào
            {flow.evaluatedAsOf && (
              <span className="font-normal text-muted-foreground">
                {' '}
                · dấu hiệu tính đến {formatVnDate(flow.evaluatedAsOf)}
              </span>
            )}
          </h3>
          <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
            {flow.sources.map((s) => (
              <li key={s.source} className="flex flex-col gap-0.5 text-sm">
                <span className="font-medium">
                  {SOURCE_LABELS[s.source]}
                  <span className="font-normal text-muted-foreground">
                    {' '}
                    · {s.rules.length} luật, {number(s.signals)} dấu hiệu
                  </span>
                </span>
                <span className="text-muted-foreground">
                  {s.rules.map((r) => r.name).join(', ') || 'Chưa có luật nào đang áp dụng'}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
          Chỉ đọc: hệ thống không ghi gì vào Moodle. Sinh viên được nhận diện bằng mã số và email
          trường, không lấy họ tên và địa chỉ IP.
        </p>
      </CardContent>
    </Card>
  );
}
