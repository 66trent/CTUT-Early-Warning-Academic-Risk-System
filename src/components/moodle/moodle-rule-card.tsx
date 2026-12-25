'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Search, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { formatVnDateTime } from '@/lib/dates';
import { toast } from '@/lib/notify';
import {
  findNewMoodleCoursesAction,
  saveMoodleRuleAction,
} from '@/modules/data-import/actions/moodle.actions';
import type {
  CategoryOptionDto,
  MoodleOverviewDto,
} from '@/modules/data-import/services/moodle-overview.service';
import { moodleRuleSchema } from '@/modules/data-import/validators/moodle';

type RuleForm = z.infer<typeof moodleRuleSchema>;
type Rule = MoodleOverviewDto['rule'];

const linkedMessage = (n: number) =>
  n > 0 ? `Đã nhận thêm ${n} lớp học phần, đang đọc dữ liệu.` : 'Không có lớp học phần mới.';

function CategoryChoices({
  categories,
  value,
  onChange,
}: {
  categories: CategoryOptionDto[];
  value: number[];
  onChange: (ids: number[]) => void;
}) {
  return (
    <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto rounded-md border p-2">
      {categories.map((c) => (
        <li key={c.id}>
          <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-muted">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={value.includes(c.id)}
              onChange={(e) =>
                onChange(e.target.checked ? [...value, c.id] : value.filter((id) => id !== c.id))
              }
            />
            <span className="flex-1">{c.name}</span>
            <span className="text-sm text-muted-foreground">
              {c.eligible > 0 ? `${c.eligible} lớp đủ điều kiện` : 'chưa có lớp đủ điều kiện'}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function RuleDialog({
  termId,
  termName,
  rule,
  categories,
}: {
  termId: string;
  termName: string;
  rule: Rule;
  categories: CategoryOptionDto[];
}) {
  const [open, setOpen] = useState(false);
  const form = useForm<RuleForm>({
    resolver: zodResolver(moodleRuleSchema),
    values: {
      termId,
      autoLink: rule.updatedAt ? rule.autoLink : true,
      // Lần đầu: chọn sẵn danh mục có lớp đủ điều kiện, Admin chỉ việc xem lại.
      categoryIds: rule.updatedAt
        ? rule.categoryIds
        : categories.filter((c) => c.eligible > 0).map((c) => c.id),
    },
  });
  const autoLink = useWatch({ control: form.control, name: 'autoLink' });
  const saving = form.formState.isSubmitting;

  const submit = form.handleSubmit(async (values) => {
    const result = await saveMoodleRuleAction(values);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(values.autoLink ? linkedMessage(result.data.linked) : 'Đã tắt nhận lớp tự động.');
    setOpen(false);
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant={rule.autoLink ? 'outline' : 'default'}>
          <Settings2 aria-hidden />
          {rule.autoLink ? 'Sửa quy tắc' : 'Bật nhận lớp tự động'}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <Form {...form}>
          <form onSubmit={(e) => void submit(e)} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Nhận lớp tự động · {termName}</DialogTitle>
              <DialogDescription>
                Khóa học trong danh mục đã chọn, có mã lớp học phần 12 chữ số và bắt đầu trong học
                kỳ sẽ tự được đồng bộ. Lớp bạn đã tắt hoặc đặt Thủ công giữ nguyên.
              </DialogDescription>
            </DialogHeader>
            <FormField
              control={form.control}
              name="autoLink"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2">
                  <FormControl>
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={field.value}
                      onChange={(e) => field.onChange(e.target.checked)}
                    />
                  </FormControl>
                  <FormLabel>Tự nhận lớp học phần mới từ Moodle</FormLabel>
                </FormItem>
              )}
            />
            {autoLink && (
              <FormField
                control={form.control}
                name="categoryIds"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Danh mục khóa học trên Moodle</FormLabel>
                    <CategoryChoices
                      categories={categories}
                      value={field.value ?? []}
                      onChange={field.onChange}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <DialogFooter>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="animate-spin" aria-hidden />}
                Lưu quy tắc
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/** Quy tắc viết thành câu + 2 nút. */
export function MoodleRuleCard({
  termId,
  termName,
  rule,
  categories,
  linkedCount,
  canEdit,
}: {
  termId: string;
  termName: string;
  rule: Rule;
  categories: CategoryOptionDto[];
  /** Số lớp hệ thống đã tự nhận. */
  linkedCount: number;
  /** Đang kết nối được Moodle. */
  canEdit: boolean;
}) {
  const [searching, setSearching] = useState(false);
  const find = async () => {
    setSearching(true);
    const result = await findNewMoodleCoursesAction({ termId });
    setSearching(false);
    if (result.ok) toast.success(linkedMessage(result.data.linked));
    else toast.error(result.message);
  };
  const eligible = categories.reduce((n, c) => Math.max(n, c.eligible), 0);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {rule.autoLink ? (
          <>
            <p>
              Khóa học thuộc danh mục{' '}
              <strong className="font-medium">
                {rule.categoryIds ? rule.categoryNames.join('; ') : 'bất kỳ'}
              </strong>
              , có mã 12 chữ số, bắt đầu trong {termName} thì tự đồng bộ.
            </p>
            <p className="text-sm text-muted-foreground">
              Đã tự nhận {linkedCount} lớp. Lớp mới mở trên Moodle được nhận trong vòng 10 phút.
              {rule.updatedAt && rule.updatedBy
                ? ` Đặt bởi ${rule.updatedBy}, ${formatVnDateTime(rule.updatedAt)}.`
                : ''}
            </p>
          </>
        ) : (
          <>
            <p>Đang tắt: mỗi lớp học phần phải bật tay ở bảng bên dưới.</p>
            <p className="text-sm text-muted-foreground">
              Bật 1 lần cho cả học kỳ, lớp mới mở trên Moodle sẽ tự được đồng bộ
              {eligible > 0 ? ` (hiện có ${eligible} lớp đủ điều kiện)` : ''}.
            </p>
          </>
        )}
      </div>
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          {rule.autoLink && (
            <Button size="sm" variant="outline" onClick={() => void find()} disabled={searching}>
              {searching ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <Search aria-hidden />
              )}
              Tìm lớp mới
            </Button>
          )}
          <RuleDialog termId={termId} termName={termName} rule={rule} categories={categories} />
        </div>
      )}
    </div>
  );
}
