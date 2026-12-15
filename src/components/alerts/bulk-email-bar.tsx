'use client';

import { Loader2, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { toast } from '@/lib/notify';
import {
  bulkStudentEmailAction,
  planBulkStudentEmailAction,
} from '@/modules/alerts/actions/alert.actions';
import { STUDENT_EMAIL_BULK_LIMIT } from '@/modules/alerts/services/student-email-template';

interface Plan {
  send: number;
  skippedSent: number;
  skippedOther: number;
}

/**
 * Thanh gửi hàng loạt (Phase 12): chọn nhiều cảnh báo → tóm tắt số thư → "Xác nhận và gửi email".
 * Mỗi sinh viên 1 thư riêng, lời nhắn tự điền theo dấu hiệu của chính em đó.
 */
export function BulkEmailBar({ alertIds, onClear }: { alertIds: string[]; onClear: () => void }) {
  const router = useRouter();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [pending, setPending] = useState(false);
  const tooMany = alertIds.length > STUDENT_EMAIL_BULK_LIMIT;

  const preview = async () => {
    setPending(true);
    const result = await planBulkStudentEmailAction({ alertIds });
    setPending(false);
    if (!result.ok) return toast.error(result.message);
    setPlan(result.data);
  };

  const confirm = async () => {
    setPending(true);
    const result = await bulkStudentEmailAction({ alertIds });
    setPending(false);
    setPlan(null);
    if (!result.ok) return toast.error(result.message);
    const { sent, skippedSent, skippedOther } = result.data;
    const skipped = skippedSent + skippedOther;
    toast.success(
      `Đã xác nhận và gửi ${sent} email${skipped > 0 ? ` · bỏ qua ${skipped} cảnh báo` : ''}`,
    );
    onClear();
    router.refresh();
  };

  if (alertIds.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border bg-primary-soft px-3 py-2 text-sm">
      <span className="font-medium">Đã chọn {alertIds.length} cảnh báo</span>
      {tooMany && (
        <span className="text-destructive">
          Mỗi lần gửi tối đa {STUDENT_EMAIL_BULK_LIMIT} thư — bỏ chọn bớt.
        </span>
      )}
      <div className="ml-auto flex gap-2">
        <Button size="sm" disabled={pending || tooMany} onClick={() => void preview()}>
          {pending ? <Loader2 className="animate-spin" /> : <Mail aria-hidden />}
          Xác nhận và gửi email
        </Button>
        <Button size="sm" variant="ghost" onClick={onClear}>
          Bỏ chọn
        </Button>
      </div>
      <AlertDialog open={plan !== null} onOpenChange={(open) => !open && setPlan(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Gửi {plan?.send ?? 0} email cho sinh viên?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="flex flex-col gap-2">
                <p>
                  Cảnh báo chưa xác nhận sẽ được xác nhận. Mỗi sinh viên nhận 1 thư riêng, lời nhắn
                  tự điền theo dấu hiệu của chính em đó.
                </p>
                {plan && plan.skippedSent > 0 && (
                  <p>Bỏ qua {plan.skippedSent} cảnh báo đã gửi email trước đó.</p>
                )}
                {plan && plan.skippedOther > 0 && (
                  <p>Bỏ qua {plan.skippedOther} cảnh báo đã đóng hoặc không thuộc lớp bạn.</p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending || !plan || plan.send === 0}
              onClick={(e) => {
                e.preventDefault();
                void confirm();
              }}
            >
              {pending && <Loader2 className="animate-spin" />}
              Gửi {plan?.send ?? 0} email
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
