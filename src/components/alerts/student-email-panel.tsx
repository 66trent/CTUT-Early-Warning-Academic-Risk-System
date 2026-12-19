'use client';

import { Loader2, Mail, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { APP_NAME } from '@/lib/app-config';
import { formatVnDateTime } from '@/lib/dates';
import { toast } from '@/lib/notify';
import { sendStudentEmailAction } from '@/modules/alerts/actions/alert.actions';
import type { AlertDetailDto } from '@/modules/alerts/services/alert-query.service';
import type { StudentEmailInfoDto } from '@/modules/alerts/services/student-email.service';
import {
  composeStudentEmail,
  STUDENT_MESSAGE_MAX,
} from '@/modules/alerts/services/student-email-template';

interface MessageEditorProps {
  info: StudentEmailInfoDto;
  detail: Pick<AlertDetailDto, 'studentName' | 'studentId'>;
  message: string;
  onChange: (message: string) => void;
}

/**
 * Lời nhắn đã tự điền (Phase 12) — Cố vấn học tập sửa được nhưng không bắt buộc; kèm xem trước
 * đúng nội dung thư sinh viên nhận (cùng hàm `composeStudentEmail` với worker).
 */
export function StudentMessageEditor({ info, detail, message, onChange }: MessageEditorProps) {
  const preview = composeStudentEmail({
    studentName: detail.studentName,
    studentId: detail.studentId,
    termName: info.termName,
    advisorName: info.advisorName,
    message,
    signals: info.signals,
    link: `${typeof window === 'undefined' ? '' : window.location.origin}/student`,
    appName: APP_NAME,
  });
  const edited = message !== info.defaultMessage;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="student-message" className="text-sm font-medium">
          Lời nhắn (đã tự điền theo dấu hiệu)
        </label>
        {edited && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onChange(info.defaultMessage)}
          >
            <RotateCcw aria-hidden />
            Dùng lại lời tự điền
          </Button>
        )}
      </div>
      <Textarea
        id="student-message"
        value={message}
        maxLength={STUDENT_MESSAGE_MAX}
        rows={8}
        onChange={(e) => onChange(e.target.value)}
      />
      <p className="text-xs text-muted-foreground">
        Gửi tới {info.studentEmail} · {message.length.toLocaleString('vi-VN')}/
        {STUDENT_MESSAGE_MAX.toLocaleString('vi-VN')} ký tự · thư không nhận trả lời.
      </p>
      <details className="rounded-md border px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium">Xem trước thư</summary>
        <p className="mt-2 font-medium">{preview.subject}</p>
        <pre className="mt-2 font-sans text-sm whitespace-pre-wrap">{preview.text}</pre>
      </details>
    </div>
  );
}

interface AcknowledgeEmailOptionProps {
  info: StudentEmailInfoDto;
  detail: Pick<AlertDetailDto, 'studentName' | 'studentId'>;
  send: boolean;
  onSendChange: (send: boolean) => void;
  message: string;
  onMessageChange: (message: string) => void;
}

/** Ô "Gửi email cho sinh viên" cạnh nút xác nhận — mặc định bật (người dùng chốt 2026-12-15). */
export function AcknowledgeEmailOption({
  info,
  detail,
  send,
  onSendChange,
  message,
  onMessageChange,
}: AcknowledgeEmailOptionProps) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={send}
            onChange={(e) => onSendChange(e.target.checked)}
          />
          Gửi email cho sinh viên khi xác nhận
        </label>
        {send && (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? 'Thu gọn lời nhắn' : 'Xem / sửa lời nhắn'}
          </Button>
        )}
      </div>
      {send && editing && (
        <StudentMessageEditor
          info={info}
          detail={detail}
          message={message}
          onChange={onMessageChange}
        />
      )}
    </div>
  );
}

/**
 * Mục "Email cho sinh viên" trong Sheet khi cảnh báo đã xác nhận, chưa đóng. Đã gửi (từ lần mở lại
 * gần nhất) → hiện thời điểm, gửi lại phải bấm xác nhận thêm.
 */
export function StudentEmailSection({
  detail,
  info,
  onSent,
}: {
  detail: AlertDetailDto;
  info: StudentEmailInfoDto;
  onSent: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(info.defaultMessage);
  const [pending, setPending] = useState(false);
  const [confirmResend, setConfirmResend] = useState(false);

  const send = async (force: boolean) => {
    setPending(true);
    const result = await sendStudentEmailAction({ alertId: detail.alertId, message, force });
    setPending(false);
    if (!result.ok) {
      if (result.code === 'ALREADY_EMAILED') setConfirmResend(true);
      toast.error(result.message);
      return;
    }
    toast.success(`Đã đưa thư gửi ${detail.studentName} vào hàng đợi gửi`);
    setOpen(false);
    setConfirmResend(false);
    onSent();
  };

  return (
    <section className="flex flex-col gap-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">Email cho sinh viên</h3>
          <p className="text-sm text-muted-foreground">
            {info.lastSentAt
              ? `Đã gửi lúc ${formatVnDateTime(info.lastSentAt)}.`
              : 'Chưa gửi email cho sinh viên về cảnh báo này.'}
          </p>
        </div>
        {!open && (
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            <Mail aria-hidden />
            {info.lastSentAt ? 'Gửi lại email' : 'Gửi email'}
          </Button>
        )}
      </div>
      {open && (
        <>
          <StudentMessageEditor
            info={info}
            detail={detail}
            message={message}
            onChange={setMessage}
          />
          {(confirmResend || info.lastSentAt) && (
            <p className="text-sm text-amber-700 dark:text-amber-300">
              Sinh viên đã nhận thư về cảnh báo này
              {info.lastSentAt ? ` lúc ${formatVnDateTime(info.lastSentAt)}` : ''}. Gửi lại sẽ thành
              thư thứ hai.
            </p>
          )}
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={pending || message.trim().length === 0}
              onClick={() => void send(confirmResend || info.lastSentAt !== null)}
            >
              {pending && <Loader2 className="animate-spin" />}
              {info.lastSentAt || confirmResend ? 'Vẫn gửi lại' : 'Gửi email'}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Hủy
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
