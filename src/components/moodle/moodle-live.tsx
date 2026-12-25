'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { getMoodlePulseAction } from '@/modules/data-import/actions/moodle.actions';

const INTERVAL_MS = 5_000;

/**
 * Trang tự hiện thay đổi: hỏi dấu "có gì mới" mỗi 5 giây, chỉ tải lại khi dấu đổi. Cửa sổ bị ẩn thì tạm
 * nghỉ, mở lại hỏi ngay.
 */
export function MoodleLive({ termId, pulse }: { termId: string; pulse: string }) {
  const router = useRouter();
  const known = useRef(pulse);
  useEffect(() => {
    known.current = pulse;
  }, [pulse]);
  useEffect(() => {
    let busy = false;
    const check = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const result = await getMoodlePulseAction({ termId });
        if (result.ok && result.data !== known.current) {
          known.current = result.data;
          router.refresh();
        }
      } catch {
        // Mất mạng thoáng qua: lần sau hỏi lại.
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(() => void check(), INTERVAL_MS);
    const onVisible = () => void check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [termId, router]);
  return null;
}
