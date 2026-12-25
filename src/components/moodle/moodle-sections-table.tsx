'use client';

import { type ColumnDef } from '@tanstack/react-table';
import { BookOpen, ChevronLeft, ChevronRight, Loader2, RefreshCw, X } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ConfirmActionButton } from '@/components/confirm-action-button';
import { DataTable } from '@/components/data-table/data-table';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatVnDateTime } from '@/lib/dates';
import { toast } from '@/lib/notify';
import {
  requestMoodleSyncAction,
  setMoodleCourseStatesAction,
} from '@/modules/data-import/actions/moodle.actions';
import type { CompareCounts } from '@/modules/data-import/moodle-presentation';
import type { MoodleSectionDto } from '@/modules/data-import/services/moodle-overview.service';
import { MODE_LABELS, SectionStateBadge, VerdictBadge } from './section-badges';

const PAGE_SIZE = 20;
type Mode = MoodleSectionDto['mode'];

const FILTERS = {
  all: 'Mọi trạng thái',
  AUTO: 'Tự động',
  MANUAL: 'Thủ công',
  OFF: 'Không đồng bộ',
  attention: 'Cần để ý',
  mismatch: 'Số liệu lệch Moodle',
} as const;
type Filter = keyof typeof FILTERS;

const NEEDS_ATTENTION = ['REVIEW', 'ERROR', 'WAITING', 'NEW_DATA'];

function matches(s: MoodleSectionDto, filter: Filter): boolean {
  if (filter === 'all') return true;
  if (filter === 'attention') return NEEDS_ATTENTION.includes(s.state);
  if (filter === 'mismatch') return s.verdict !== null && s.verdict !== 'MATCH';
  return s.mode === filter;
}

/** "22:03 23/12" — bảng nhiều cột nên bỏ năm. */
const shortTime = (iso: string) => formatVnDateTime(iso).slice(0, -5);

/** "70 / 70" — số bên hệ thống lệch thì tô đậm. */
function Compare({ section, field }: { section: MoodleSectionDto; field: keyof CompareCounts }) {
  const { moodle, ewars } = section;
  if (!moodle && !ewars) return <span className="text-muted-foreground">—</span>;
  const differs = moodle && ewars && moodle[field] !== ewars[field];
  return (
    <span className="tabular-nums">
      {moodle?.[field] ?? '—'} /{' '}
      <span className={differs ? 'font-semibold text-amber-700 dark:text-amber-400' : undefined}>
        {ewars?.[field] ?? '—'}
      </span>
    </span>
  );
}

const STATE_ACTIONS: Record<
  Mode,
  { trigger: string; title: (n: number) => string; description: string; success: string }
> = {
  AUTO: {
    trigger: 'Tự động',
    title: (n) => `Chuyển ${n} lớp học phần sang Tự động?`,
    description:
      'Moodle có thay đổi là hệ thống tự đọc, tự nhập và tự đánh giá. Đợt có hơn 10% dòng lỗi hoặc ký hiệu điểm danh lạ vẫn chờ bạn. Dữ liệu đang chờ xác nhận của các lớp này được thay bằng bản đọc mới nhất.',
    success: 'Đã chuyển sang Tự động, đang đọc dữ liệu.',
  },
  MANUAL: {
    trigger: 'Thủ công',
    title: (n) => `Chuyển ${n} lớp học phần sang Thủ công?`,
    description:
      'Hệ thống chỉ báo khi Moodle có dữ liệu mới. Dữ liệu được nhập sau khi bạn bấm Đồng bộ rồi Xác nhận.',
    success: 'Đã chuyển sang Thủ công.',
  },
  OFF: {
    trigger: 'Không đồng bộ',
    title: (n) => `Ngừng đồng bộ ${n} lớp học phần?`,
    description:
      'Hệ thống không đọc các lớp này nữa và không tự nhận lại. Dữ liệu đã nhập giữ nguyên.',
    success: 'Đã ngừng đồng bộ.',
  },
};

function StateButton({
  termId,
  state,
  rows,
  onDone,
}: {
  termId: string;
  state: Mode;
  rows: MoodleSectionDto[];
  onDone: () => void;
}) {
  const text = STATE_ACTIONS[state];
  return (
    <ConfirmActionButton
      trigger={text.trigger}
      title={text.title(rows.length)}
      description={text.description}
      confirmLabel={text.trigger}
      successMessage={text.success}
      onConfirm={async () => {
        const result = await setMoodleCourseStatesAction({
          termId,
          moodleCourseIds: rows.map((r) => r.moodleCourseId),
          state,
        });
        if (result.ok) {
          const [first] = result.data.skipped;
          if (first) {
            toast.warning(`${result.data.skipped.length} lớp không đổi được`, {
              description: `${first.label}: ${first.reason}`,
            });
          }
          onDone();
        }
        return result;
      }}
    />
  );
}

/** "Đồng bộ ngay": mọi lớp đang bật, hoặc các lớp được chọn. */
export function SyncNowButton({
  termId,
  linkIds,
  label = 'Đồng bộ ngay',
  disabled = false,
  onDone,
}: {
  termId: string;
  linkIds?: string[];
  label?: string;
  disabled?: boolean;
  onDone?: () => void;
}) {
  const [pending, setPending] = useState(false);
  const run = async () => {
    setPending(true);
    const result = await requestMoodleSyncAction({ termId, linkIds });
    setPending(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    const { courses, skipped } = result.data;
    toast.success(`Đang đọc ${courses} lớp học phần, trang tự cập nhật khi xong.`, {
      description:
        skipped.length > 0
          ? `Bỏ qua ${skipped.length} lớp đang đọc hoặc còn dữ liệu chờ xác nhận.`
          : undefined,
    });
    onDone?.();
  };
  return (
    <Button size="sm" variant="outline" disabled={disabled || pending} onClick={() => void run()}>
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
      {label}
    </Button>
  );
}

function BulkBar({
  termId,
  chosen,
  filtered,
  connected,
  onSelectAll,
  onClear,
}: {
  termId: string;
  chosen: MoodleSectionDto[];
  filtered: number;
  connected: boolean;
  onSelectAll: () => void;
  onClear: () => void;
}) {
  const syncable = chosen.flatMap((s) => (s.mode !== 'OFF' && s.linkId ? [s.linkId] : []));
  return (
    <div
      role="region"
      aria-label="Thao tác với các lớp đã chọn"
      className="flex flex-wrap items-center gap-2 rounded-md bg-primary-soft px-3 py-2"
    >
      <span className="font-medium">Đã chọn {chosen.length} lớp</span>
      {chosen.length < filtered && (
        <Button size="sm" variant="link" className="px-1" onClick={onSelectAll}>
          Chọn cả {filtered} lớp đang lọc
        </Button>
      )}
      <span className="mx-1 text-sm text-muted-foreground">Chuyển sang:</span>
      {(['AUTO', 'MANUAL', 'OFF'] as const).map((state) => (
        <StateButton key={state} termId={termId} state={state} rows={chosen} onDone={onClear} />
      ))}
      <SyncNowButton
        termId={termId}
        linkIds={syncable}
        label="Đồng bộ lại"
        disabled={!connected || syncable.length === 0}
        onDone={onClear}
      />
      <Button size="sm" variant="ghost" onClick={onClear} aria-label="Bỏ chọn">
        <X aria-hidden />
      </Button>
    </div>
  );
}

const baseColumns: ColumnDef<MoodleSectionDto>[] = [
  {
    accessorKey: 'sectionCode',
    header: 'Lớp học phần',
    meta: { mobile: 'title' },
    cell: ({ row: { original: s } }) => (
      <span className="flex flex-col whitespace-normal md:min-w-36">
        {s.linkId ? (
          <Link
            href={`/admin/moodle/${s.linkId}`}
            className="font-medium hover:text-primary hover:underline"
          >
            {s.courseName}
          </Link>
        ) : (
          <span className="font-medium">{s.courseName}</span>
        )}
        <span className="text-xs text-muted-foreground tabular-nums">{s.sectionCode}</span>
      </span>
    ),
  },
  {
    accessorKey: 'mode',
    header: 'Đồng bộ',
    cell: ({ row: { original: s } }) => (
      <span className="flex flex-col">
        <span className={s.mode === 'OFF' ? 'text-muted-foreground' : undefined}>
          {MODE_LABELS[s.mode]}
        </span>
        {s.blocked && <span className="text-xs text-muted-foreground">{s.blocked}</span>}
        {s.autoLinked && s.mode !== 'OFF' && (
          <span className="text-xs text-muted-foreground">Tự nhận</span>
        )}
      </span>
    ),
  },
  {
    accessorKey: 'state',
    header: 'Tình trạng',
    cell: ({ row: { original: s } }) =>
      s.mode === 'OFF' ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span className="flex flex-col items-start gap-1">
          <SectionStateBadge state={s.state} />
          <span className="text-xs text-muted-foreground tabular-nums">
            {s.lastSyncAt ? shortTime(s.lastSyncAt) : 'Chưa đọc lần nào'}
          </span>
        </span>
      ),
  },
  {
    id: 'students',
    header: 'Sinh viên',
    enableSorting: false,
    cell: ({ row }) => <Compare section={row.original} field="students" />,
  },
  {
    id: 'sessions',
    header: 'Buổi',
    enableSorting: false,
    cell: ({ row }) => <Compare section={row.original} field="sessions" />,
  },
  {
    id: 'activities',
    header: 'Bài',
    enableSorting: false,
    cell: ({ row }) => <Compare section={row.original} field="activities" />,
  },
  {
    accessorKey: 'verdict',
    header: 'Đối chiếu',
    cell: ({ row: { original: s } }) =>
      s.verdict ? (
        <VerdictBadge verdict={s.verdict} />
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
];

function Pager({
  page,
  pages,
  total,
  onChange,
}: {
  page: number;
  pages: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const from = page * PAGE_SIZE + 1;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
      <span>
        Hiển thị {from}–{Math.min(total, from + PAGE_SIZE - 1)} / {total}
      </span>
      <span className="flex gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={page === 0}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft aria-hidden />
          Trước
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={page >= pages - 1}
          onClick={() => onChange(page + 1)}
        >
          Sau
          <ChevronRight aria-hidden />
        </Button>
      </span>
    </div>
  );
}

/** Bảng lớp học phần: lọc, chọn nhiều lớp để thao tác 1 lần, đối chiếu số đếm Moodle / hệ thống. */
export function MoodleSectionsTable({
  termId,
  sections,
  connected,
}: {
  termId: string;
  sections: MoodleSectionDto[];
  connected: boolean;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [course, setCourse] = useState('all');
  const [text, setText] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());

  const courses = useMemo(
    () => [...new Set(sections.map((s) => s.courseName))].sort((a, b) => a.localeCompare(b, 'vi')),
    [sections],
  );
  const filtered = useMemo(() => {
    const needle = text.trim().toLowerCase();
    return sections.filter(
      (s) =>
        matches(s, filter) &&
        (course === 'all' || s.courseName === course) &&
        (!needle ||
          `${s.sectionCode} ${s.courseName} ${s.shortname}`.toLowerCase().includes(needle)),
    );
  }, [sections, filter, course, text]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const rows = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  // Chỉ thao tác với lớp đang nhìn thấy theo bộ lọc, không giữ lựa chọn "ẩn".
  const chosen = filtered.filter((s) => selected.has(s.moodleCourseId));
  const pageChosen = rows.length > 0 && rows.every((r) => selected.has(r.moodleCourseId));
  const clear = () => setSelected(new Set());
  const toggle = (ids: number[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  const refilter = (apply: () => void) => {
    apply();
    setPage(0);
  };

  const columns: ColumnDef<MoodleSectionDto>[] = [
    {
      id: 'select',
      enableSorting: false,
      meta: { mobile: 'lead', label: 'Chọn' },
      header: () => (
        <input
          type="checkbox"
          className="size-4 accent-primary"
          aria-label="Chọn mọi lớp trên trang"
          checked={pageChosen}
          disabled={rows.length === 0}
          onChange={(e) =>
            toggle(
              rows.map((r) => r.moodleCourseId),
              e.target.checked,
            )
          }
        />
      ),
      cell: ({ row: { original: s } }) => (
        <input
          type="checkbox"
          className="size-4 accent-primary"
          aria-label={`Chọn lớp ${s.sectionCode}`}
          checked={selected.has(s.moodleCourseId)}
          onChange={(e) => toggle([s.moodleCourseId], e.target.checked)}
        />
      ),
    },
    ...baseColumns,
  ];

  if (sections.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Chưa có lớp học phần nào trong học kỳ này"
        description="Khóa học trên Moodle cần có mã lớp học phần 12 chữ số ở ô “Mã số ID khóa học” và ngày bắt đầu trong học kỳ."
      />
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Input
          className="w-full sm:w-64"
          placeholder="Tìm mã lớp hoặc tên học phần"
          aria-label="Tìm mã lớp hoặc tên học phần"
          value={text}
          onChange={(e) => refilter(() => setText(e.target.value))}
        />
        <Select value={filter} onValueChange={(v) => refilter(() => setFilter(v as Filter))}>
          <SelectTrigger className="w-full sm:w-52" aria-label="Lọc theo trạng thái">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(FILTERS) as Filter[]).map((f) => (
              <SelectItem key={f} value={f}>
                {FILTERS[f]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {courses.length > 1 && (
          <Select value={course} onValueChange={(v) => refilter(() => setCourse(v))}>
            <SelectTrigger className="w-full sm:w-60" aria-label="Lọc theo học phần">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi học phần</SelectItem>
              {courses.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {chosen.length > 0 && (
        <BulkBar
          termId={termId}
          chosen={chosen}
          filtered={filtered.length}
          connected={connected}
          onSelectAll={() =>
            toggle(
              filtered.map((s) => s.moodleCourseId),
              true,
            )
          }
          onClear={clear}
        />
      )}
      <DataTable
        columns={columns}
        data={rows}
        getRowId={(r) => String(r.moodleCourseId)}
        emptyMessage="Không có lớp học phần nào khớp bộ lọc."
      />
      {filtered.length > PAGE_SIZE && (
        <Pager page={current} pages={pages} total={filtered.length} onChange={setPage} />
      )}
      <p className="text-sm text-muted-foreground">
        Cột Sinh viên, Buổi, Bài: số trên Moodle / số trong hệ thống.
      </p>
    </div>
  );
}
