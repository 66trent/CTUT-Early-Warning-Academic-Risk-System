'use client';

import {
  CircleCheck,
  CloudDownload,
  FileWarning,
  FileX,
  Hash,
  type LucideIcon,
  ListChecks,
  PencilLine,
  TriangleAlert,
  UserMinus,
  UserX,
} from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { ConfirmActionButton } from '@/components/confirm-action-button';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/lib/notify';
import {
  confirmMoodleSyncAction,
  confirmMoodleSymbolsAction,
  discardMoodleSyncAction,
  requestMoodleSyncAction,
} from '@/modules/data-import/actions/moodle.actions';
import type { ActionResult } from '@/lib/errors';
import type {
  MoodleTodoDto,
  TodoBatch,
  TodoSection,
} from '@/modules/data-import/services/moodle-overview.service';

type Mark = 'P' | 'L' | 'E' | 'A';
const MARK_LABELS: Record<Mark, string> = {
  P: 'Có mặt',
  L: 'Đi trễ',
  E: 'Vắng có phép',
  A: 'Vắng không phép',
};

function TodoRow({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-medium">{title}</p>
          <div className="text-sm text-muted-foreground">{children}</div>
        </div>
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </li>
  );
}

/** Tên lớp có link tới trang chi tiết; dài quá thì rút gọn. */
function SectionLinks({ sections, limit = 5 }: { sections: TodoSection[]; limit?: number }) {
  return (
    <span>
      {sections.slice(0, limit).map((s, i) => (
        <span key={s.sectionCode}>
          {i > 0 && ', '}
          <Link href={`/admin/moodle/${s.linkId ?? ''}`} className="text-primary hover:underline">
            {s.courseName} ({s.sectionCode})
          </Link>
        </span>
      ))}
      {sections.length > limit && ` và ${sections.length - limit} lớp khác`}
    </span>
  );
}

function SyncButton({ termId, sections }: { termId: string; sections: TodoSection[] }) {
  const [pending, setPending] = useState(false);
  const linkIds = sections.flatMap((s) => (s.linkId ? [s.linkId] : []));
  const run = async () => {
    setPending(true);
    const result = await requestMoodleSyncAction({ termId, linkIds });
    setPending(false);
    if (result.ok) toast.success(`Đang đọc lại ${result.data.courses} lớp học phần.`);
    else toast.error(result.message);
  };
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => void run()}>
      <CloudDownload aria-hidden />
      Đọc lại
    </Button>
  );
}

function SymbolsRow({ termId, symbols }: { termId: string; symbols: MoodleTodoDto['symbols'] }) {
  const keyOf = (s: MoodleTodoDto['symbols'][number]) => `${s.acronym}|${s.description ?? ''}`;
  const [marks, setMarks] = useState<Record<string, Mark | undefined>>({});
  const [saving, setSaving] = useState(false);
  const markOf = (s: MoodleTodoDto['symbols'][number]) =>
    marks[keyOf(s)] ?? s.suggested ?? undefined;
  const sections = new Set(symbols.flatMap((s) => s.sectionCodes)).size;
  const submit = async () => {
    setSaving(true);
    const result = await confirmMoodleSymbolsAction({
      termId,
      entries: symbols.map((s) => ({
        acronym: s.acronym,
        description: s.description,
        mark: markOf(s),
      })),
    });
    setSaving(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(
      result.data.released > 0
        ? `Đã ghi nhớ ký hiệu, đang nhập tiếp ${result.data.released} lớp.`
        : 'Đã ghi nhớ ký hiệu. Lớp Thủ công vẫn chờ bạn xác nhận nhập.',
    );
  };
  return (
    <TodoRow
      icon={PencilLine}
      title={`${symbols.length} ký hiệu điểm danh chưa rõ nghĩa, ${sections} lớp đang chờ`}
      action={
        <Button
          size="sm"
          disabled={saving || symbols.some((s) => !markOf(s))}
          onClick={() => void submit()}
        >
          Xác nhận ký hiệu
        </Button>
      }
    >
      <p>Xác nhận 1 lần, các lớp khác dùng cùng ký hiệu sẽ không phải hỏi lại.</p>
      <ul className="mt-2 flex flex-col gap-2 text-foreground">
        {symbols.map((s) => (
          <li key={keyOf(s)} className="flex flex-wrap items-center gap-2">
            <span>
              <strong className="font-medium">{s.acronym}</strong>
              {s.description ? ` (${s.description})` : ''} tính là
            </span>
            <Select
              value={markOf(s) ?? ''}
              onValueChange={(v) => setMarks((m) => ({ ...m, [keyOf(s)]: v as Mark }))}
            >
              <SelectTrigger className="w-48" aria-label={`Nghĩa của ký hiệu ${s.acronym}`}>
                <SelectValue placeholder="Chọn trạng thái" />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(MARK_LABELS) as Mark[]).map((m) => (
                  <SelectItem key={m} value={m}>
                    {MARK_LABELS[m]}
                    {s.suggested === m ? ' (gợi ý)' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </li>
        ))}
      </ul>
    </TodoRow>
  );
}

/** Nhập / hủy nhiều đợt: gọi lần lượt, dừng ở lỗi đầu tiên để báo đúng lý do. */
async function eachBatch(
  batches: TodoBatch[],
  run: (b: TodoBatch) => Promise<ActionResult<unknown>>,
): Promise<ActionResult<unknown>> {
  for (const b of batches) {
    const result = await run(b);
    if (!result.ok) return result;
  }
  return { ok: true, data: null };
}
const confirmOne = (b: TodoBatch) =>
  confirmMoodleSyncAction({ runId: b.runId, sectionCode: b.sectionCode });
const discardOne = (b: TodoBatch) =>
  discardMoodleSyncAction({ runId: b.runId, sectionCode: b.sectionCode });

function BatchButtons({ batches, primary }: { batches: TodoBatch[]; primary: boolean }) {
  const many = batches.length > 1;
  return (
    <>
      <ConfirmActionButton
        trigger={many ? `Nhập ${batches.length} lớp` : 'Xác nhận nhập'}
        triggerVariant={primary ? 'default' : 'outline'}
        title={
          many ? `Nhập dữ liệu ${batches.length} lớp học phần?` : 'Nhập dữ liệu lớp học phần này?'
        }
        description="Dòng hợp lệ được ghi vào hệ thống, dòng lỗi bị bỏ qua."
        confirmLabel="Nhập"
        successMessage="Đang nhập dữ liệu, trang tự cập nhật khi xong."
        onConfirm={() => eachBatch(batches, confirmOne)}
      />
      <ConfirmActionButton
        trigger="Hủy"
        triggerVariant="ghost"
        title={many ? `Hủy dữ liệu chờ của ${batches.length} lớp?` : 'Hủy dữ liệu đang chờ?'}
        description="Dữ liệu đã nhập trước đó giữ nguyên. Lần đồng bộ sau sẽ đọc lại từ Moodle."
        confirmLabel="Hủy dữ liệu chờ"
        successMessage="Đã hủy dữ liệu chờ."
        destructive
        onConfirm={() => eachBatch(batches, discardOne)}
      />
    </>
  );
}

function BatchRow({ batch, title }: { batch: TodoBatch; title: string }) {
  return (
    <TodoRow
      icon={FileWarning}
      title={title}
      action={
        <>
          <Button asChild size="sm" variant="outline">
            <Link href={`/admin/imports/${batch.batchId}`}>Xem dòng lỗi</Link>
          </Button>
          {batch.message === null && <BatchButtons batches={[batch]} primary={false} />}
        </>
      }
    >
      <SectionLinks sections={[batch]} />
      {batch.message ? `: ${batch.message}` : `: ${batch.errorRows}/${batch.totalRows} dòng lỗi.`}
    </TodoRow>
  );
}

/** Chỉ các việc hệ thống không tự làm được; mỗi việc kèm đúng nút cần bấm. */
export function MoodleTodo({
  termId,
  todo,
  moodleUrl,
  idleText,
}: {
  termId: string;
  todo: MoodleTodoDto;
  moodleUrl: string | null;
  /** Câu hiện khi không có việc nào — tùy hệ thống đang đọc hay Moodle đang mất kết nối. */
  idleText: string;
}) {
  if (todo.count === 0) {
    return <EmptyState icon={CircleCheck} title="Không có việc cần xử lý" description={idleText} />;
  }
  return (
    <ul className="flex flex-col divide-y">
      {todo.symbols.length > 0 && <SymbolsRow termId={termId} symbols={todo.symbols} />}
      {todo.toConfirm.length > 0 && (
        <TodoRow
          icon={ListChecks}
          title={`${todo.toConfirm.length} lớp Thủ công chờ xác nhận nhập`}
          action={<BatchButtons batches={todo.toConfirm} primary />}
        >
          <SectionLinks sections={todo.toConfirm} />
        </TodoRow>
      )}
      {todo.highError.map((b) => (
        <BatchRow key={b.batchId} batch={b} title="Hơn 10% dòng lỗi, hệ thống không tự nhập" />
      ))}
      {todo.rejected.map((b) => (
        <BatchRow
          key={b.batchId}
          batch={{ ...b, message: b.message ?? 'Dữ liệu không đúng cấu trúc.' }}
          title="Dữ liệu bị từ chối"
        />
      ))}
      {todo.readErrors.length > 0 && (
        <TodoRow
          icon={TriangleAlert}
          title={`${todo.readErrors.length} lớp không đọc được từ Moodle`}
          action={<SyncButton termId={termId} sections={todo.readErrors} />}
        >
          <ul>
            {todo.readErrors.slice(0, 5).map((s) => (
              <li key={s.sectionCode}>
                <SectionLinks sections={[s]} />: {s.error}
              </li>
            ))}
          </ul>
          {todo.readErrors.length > 5 && `và ${todo.readErrors.length - 5} lớp khác`}
        </TodoRow>
      )}
      {todo.newData.length > 0 && (
        <TodoRow
          icon={CloudDownload}
          title={`${todo.newData.length} lớp Thủ công có dữ liệu mới trên Moodle`}
          action={<SyncButton termId={termId} sections={todo.newData} />}
        >
          <SectionLinks sections={todo.newData} />
        </TodoRow>
      )}
      {todo.unknownStudents.sections.length > 0 && (
        <TodoRow
          icon={UserX}
          title={`${todo.unknownStudents.total} sinh viên trên Moodle chưa có hồ sơ`}
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/imports">Nhập danh sách sinh viên</Link>
            </Button>
          }
        >
          Các em này đang được bỏ qua. <SectionLinks sections={todo.unknownStudents.sections} />
        </TodoRow>
      )}
      {todo.missingCode.length > 0 && (
        <TodoRow
          icon={Hash}
          title={`${todo.missingCode.length} khóa học chưa có mã lớp học phần 12 chữ số`}
        >
          Ghi mã vào ô “Mã số ID khóa học” trên Moodle, hệ thống sẽ tự nhận.
          <ul className="mt-1">
            {todo.missingCode.slice(0, 5).map((c) => (
              <li key={c.moodleCourseId}>
                {moodleUrl ? (
                  <a
                    href={`${moodleUrl}/course/edit.php?id=${c.moodleCourseId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                  >
                    {c.fullname}
                  </a>
                ) : (
                  c.fullname
                )}
                {c.idnumber ? `: đang ghi "${c.idnumber}"` : ''}
              </li>
            ))}
          </ul>
          {todo.missingCode.length > 5 && `và ${todo.missingCode.length - 5} khóa khác`}
        </TodoRow>
      )}
      {todo.departures.length > 0 && (
        <TodoRow
          icon={todo.departures.some((d) => d.left > 0) ? UserMinus : FileX}
          title={`${todo.departures.length} lớp có sinh viên rời khóa hoặc bài bị xóa trên Moodle`}
        >
          Hệ thống không tự xóa dữ liệu. Mở từng lớp để xem:{' '}
          <SectionLinks sections={todo.departures} />
        </TodoRow>
      )}
    </ul>
  );
}
