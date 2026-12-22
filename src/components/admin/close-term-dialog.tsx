'use client';

import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from '@/lib/notify';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { requestTermClosingAction } from '@/modules/rule-engine/actions/evaluation.actions';

/**
 * "Chốt học kỳ" (docs/rules/08): xác nhận → lần chạy đánh giá cuối; chạy xong hệ thống mới đặt học kỳ "đã chốt".
 */
export function CloseTermDialog({
  termId,
  termName,
  canChooseAsOf,
}: {
  termId: string;
  termName: string;
  canChooseAsOf: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [asOfDate, setAsOfDate] = useState('');
  const [pending, setPending] = useState(false);

  const confirm = async () => {
    setPending(true);
    const result = await requestTermClosingAction({ termId, asOfDate });
    setPending(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(`Đang chạy đánh giá cuối, ${termName} sẽ được chốt khi chạy xong.`);
    setOpen(false);
    router.push(`/admin/evaluations/${result.data.runId}`);
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          Chốt học kỳ
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Chốt {termName}?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="grid gap-3">
              <p>
                Hệ thống chạy đánh giá lần cuối rồi chốt học kỳ. Sau khi chốt, học kỳ không nhận
                thêm dữ liệu và không chạy đánh giá mới. <strong>Không thể mở lại.</strong>
              </p>
              {canChooseAsOf && (
                <div className="grid gap-2 text-foreground">
                  <Label htmlFor="close-as-of">Tính đến ngày (để trống là hôm nay)</Label>
                  <Input
                    id="close-as-of"
                    type="date"
                    value={asOfDate}
                    onChange={(e) => setAsOfDate(e.target.value)}
                  />
                </div>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Hủy</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={(e) => {
              e.preventDefault();
              void confirm();
            }}
          >
            {pending && <Loader2 className="animate-spin" />}
            Chạy đánh giá cuối và chốt
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
