'use client';

import { CheckCircle2, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from '@/lib/notify';
import { confirmStatusMapsAction } from '@/modules/data-import/actions/import.actions';
import type { StatusMapItemDto } from '@/modules/data-import/services/attendance-status-map.service';

type Mark = 'P' | 'L' | 'E' | 'A';

const MARK_LABELS: Record<Mark, string> = {
  P: 'Có mặt',
  L: 'Đi trễ',
  E: 'Vắng có phép',
  A: 'Vắng không phép',
};
const MARKS = Object.keys(MARK_LABELS) as Mark[];
const keyOf = (m: Pick<StatusMapItemDto, 'sectionCode' | 'acronym'>) =>
  `${m.sectionCode}|${m.acronym}`;

/**
 * Admin xác nhận ký hiệu điểm danh của từng lớp học phần (docs/rules/10, 12): hệ thống gợi ý theo
 * mô tả / ký hiệu, Admin chọn lại nếu cần. Chưa xác nhận hết thì chưa nhập được đợt nhập.
 */
export function StatusMapForm({
  batchId,
  items,
  editable,
}: {
  batchId: string;
  items: StatusMapItemDto[];
  /** Đợt nhập đang chờ xác nhận. */
  editable: boolean;
}) {
  const pending = items.filter((i) => !i.confirmedMark);
  const [marks, setMarks] = useState<Record<string, Mark | undefined>>(() =>
    Object.fromEntries(pending.map((i) => [keyOf(i), i.suggested ?? undefined])),
  );
  const [saving, setSaving] = useState(false);
  const missing = pending.filter((i) => !marks[keyOf(i)]).length;

  const submit = async () => {
    setSaving(true);
    const result = await confirmStatusMapsAction({
      batchId,
      entries: pending.map((i) => ({
        sectionCode: i.sectionCode,
        acronym: i.acronym,
        mark: marks[keyOf(i)],
      })),
    });
    setSaving(false);
    if (result.ok) toast.success(`Đã xác nhận ${result.data.confirmed} ký hiệu điểm danh.`);
    else toast.error(result.message);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Lớp học phần</TableHead>
              <TableHead>Ký hiệu</TableHead>
              <TableHead>Mô tả trong file</TableHead>
              <TableHead>Tính là</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const key = keyOf(item);
              return (
                <TableRow key={key} className="even:bg-muted">
                  <TableCell className="tabular-nums">{item.sectionCode}</TableCell>
                  <TableCell className="font-medium">{item.acronym}</TableCell>
                  <TableCell>{item.description ?? '—'}</TableCell>
                  <TableCell>
                    {item.confirmedMark ? (
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 aria-hidden className="size-4 text-emerald-600" />
                        {MARK_LABELS[item.confirmedMark]} (đã xác nhận)
                      </span>
                    ) : editable ? (
                      <Select
                        value={marks[key] ?? ''}
                        onValueChange={(v) => setMarks((m) => ({ ...m, [key]: v as Mark }))}
                      >
                        <SelectTrigger
                          className="w-full sm:w-60"
                          aria-label={`Trạng thái của ký hiệu ${item.acronym}`}
                        >
                          <SelectValue placeholder="Chọn trạng thái" />
                        </SelectTrigger>
                        <SelectContent>
                          {MARKS.map((mark) => (
                            <SelectItem key={mark} value={mark}>
                              {MARK_LABELS[mark]}
                              {item.suggested === mark ? ' (gợi ý)' : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      'Chưa xác nhận'
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {editable && pending.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" onClick={() => void submit()} disabled={saving || missing > 0}>
            {saving && <Loader2 aria-hidden className="animate-spin" />}
            Xác nhận {pending.length} ký hiệu
          </Button>
          {missing > 0 && (
            <p className="text-sm text-muted-foreground">
              Còn {missing} ký hiệu hệ thống không đoán được — hãy chọn trạng thái.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
