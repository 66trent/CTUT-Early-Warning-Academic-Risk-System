'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Pencil } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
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
import { Input } from '@/components/ui/input';
import { toast } from '@/lib/notify';
import { setMoodleLinkAction } from '@/modules/data-import/actions/moodle.actions';
import type { MoodleSectionDto } from '@/modules/data-import/services/moodle-overview.service';
import { moodleLinkSchema } from '@/modules/data-import/validators/moodle';

/** Sửa mã / tên học phần của 1 lớp (mặc định suy từ mã lớp và tên khóa Moodle). */
export function CourseInfoDialog({
  termId,
  section,
}: {
  termId: string;
  section: MoodleSectionDto;
}) {
  const [open, setOpen] = useState(false);
  const form = useForm<z.infer<typeof moodleLinkSchema>>({
    resolver: zodResolver(moodleLinkSchema),
    values: {
      termId,
      moodleCourseId: section.moodleCourseId,
      enabled: section.mode !== 'OFF',
      courseId: section.courseId ?? '',
      courseName: section.courseName,
    },
  });
  const submit = form.handleSubmit(async (values) => {
    const result = await setMoodleLinkAction(values);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success('Đã lưu, áp dụng từ lần đọc sau.');
    setOpen(false);
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Pencil aria-hidden />
          Sửa học phần
        </Button>
      </DialogTrigger>
      <DialogContent>
        <Form {...form}>
          <form onSubmit={(e) => void submit(e)} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Học phần của lớp {section.sectionCode}</DialogTitle>
              <DialogDescription>
                Mã học phần mặc định là mã lớp bỏ 2 số cuối. Sửa khi mã hoặc tên trên Moodle chưa
                đúng.
              </DialogDescription>
            </DialogHeader>
            <FormField
              control={form.control}
              name="courseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Mã học phần</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="courseName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tên học phần</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                Lưu
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
