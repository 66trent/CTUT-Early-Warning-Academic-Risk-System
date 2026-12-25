/**
 * Trạng thái kết nối Moodle (Phase 18b — docs/rules/12): gọi thử trước khi đọc hàng loạt để Moodle treo
 * không làm nghẽn hàng đợi; ghi `MoodleConnectionState` và báo chuông Admin đúng 1 lần / đợt sự cố.
 */
import { getDataSource } from '@/db/data-source';
import {
  MOODLE_CONNECTION_ID,
  MoodleConnectionState,
} from '@/db/entities/moodle-connection-state.entity';
import { formatVnDateTime } from '@/lib/dates';
import { getEnv, isMoodleConfigured, moodleBrowserUrl } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { notifyAdmins } from '@/modules/alerts/services/update-notification.service';
import { createMoodleClient, type MoodleClient, MoodleError } from '../moodle/client';
import { siteInfoSchema } from '../moodle/schemas';

/** Gọi thử: chờ ngắn, không để 1 lần gọi thử chiếm hàng đợi cả phút. */
const PROBE = { timeoutMs: 8_000, retries: 1 } as const;
/** Mở trang: người dùng đang chờ → không thử lại. */
const PAGE = { timeoutMs: 5_000, retries: 0 } as const;

/** Client theo biến môi trường; chưa cấu hình → lỗi nghiệp vụ (trang hiện hướng dẫn). */
export function getMoodleClientFromEnv(): MoodleClient {
  const env = getEnv();
  if (!isMoodleConfigured(env) || !env.MOODLE_BASE_URL || !env.MOODLE_WS_TOKEN) {
    throw new AppError(
      'MOODLE_NOT_CONFIGURED',
      'Chưa khai báo địa chỉ và mã truy cập Moodle cho hệ thống.',
    );
  }
  return createMoodleClient({ baseUrl: env.MOODLE_BASE_URL, token: env.MOODLE_WS_TOKEN });
}

/** Thông báo lỗi Moodle dễ hiểu cho Admin (KHÔNG chứa token, tên hàm kỹ thuật). */
export function describeMoodleError(error: unknown): string {
  if (error instanceof AppError) return error.message;
  if (error instanceof MoodleError) {
    if (error.code === 'invalidtoken')
      return 'Mã truy cập Moodle không hợp lệ hoặc đã bị thu hồi. Cần cấp lại mã trên Moodle.';
    if (error.code === 'accessexception')
      return 'Tài khoản đồng bộ chưa được cấp đủ quyền đọc trên Moodle. Cần cài lại tiện ích EWARS trên Moodle.';
    return error.message;
  }
  return error instanceof Error ? error.message : 'Lỗi không xác định khi đọc Moodle.';
}

async function changeState(
  apply: (prev: MoodleConnectionState | null) => Omit<MoodleConnectionState, 'id'>,
): Promise<{ prev: MoodleConnectionState | null; next: Omit<MoodleConnectionState, 'id'> }> {
  return (await getDataSource()).transaction(async (em) => {
    const prev = await em.findOne(MoodleConnectionState, {
      where: { id: MOODLE_CONNECTION_ID },
      lock: { mode: 'pessimistic_write' },
    });
    const next = apply(prev);
    await em.upsert(MoodleConnectionState, { id: MOODLE_CONNECTION_ID, ...next }, ['id']);
    return { prev, next };
  });
}

export async function recordMoodleUp(siteUrl: string | null, now = new Date()): Promise<void> {
  const { prev } = await changeState((p) => ({
    status: 'UP',
    since: p?.status === 'UP' ? p.since : now,
    lastOkAt: now,
    lastError: null,
    siteUrl: siteUrl ?? p?.siteUrl ?? null,
  }));
  if (prev?.status !== 'DOWN') return;
  logger.info('đã có lại kết nối Moodle');
  await notifyAdmins({
    kind: 'MOODLE_UP',
    title: 'Đã có lại kết nối Moodle',
    body: `Gián đoạn từ ${formatVnDateTime(prev.since)} đến ${formatVnDateTime(now)}. Hệ thống đang đọc bù dữ liệu còn thiếu.`,
    link: '/admin/moodle',
  });
}

export async function recordMoodleDown(message: string, now = new Date()): Promise<void> {
  const { prev } = await changeState((p) => ({
    status: 'DOWN',
    since: p?.status === 'DOWN' ? p.since : now,
    lastOkAt: p?.lastOkAt ?? null,
    lastError: message,
    siteUrl: p?.siteUrl ?? null,
  }));
  if (prev?.status === 'DOWN') return;
  logger.warn({ err: message }, 'mất kết nối Moodle');
  await notifyAdmins({
    kind: 'MOODLE_DOWN',
    title: 'Mất kết nối Moodle',
    body: `${message} Dữ liệu mới tạm thời chưa vào hệ thống; khi Moodle hoạt động lại, hệ thống tự đọc bù.`,
    link: '/admin/moodle',
  });
}

/**
 * Gọi thử Moodle và ghi trạng thái. `false` = không dùng được (không trả lời, mã truy cập hết hạn…): dừng,
 * không thử từng lớp; lần dò sau tự thử lại.
 */
export async function probeMoodle(client: MoodleClient): Promise<boolean> {
  try {
    const info = siteInfoSchema.parse(
      await client.call('core_webservice_get_site_info', {}, PROBE),
    );
    await recordMoodleUp(info.siteurl ?? null);
    return true;
  } catch (error) {
    await recordMoodleDown(describeMoodleError(error));
    return false;
  }
}

export interface MoodleConnectionDto {
  configured: boolean;
  ok: boolean;
  siteName: string | null;
  /** Bản Moodle rút gọn, VD "5.3". */
  release: string | null;
  /** Địa chỉ mở được bằng trình duyệt. */
  siteUrl: string | null;
  error: string | null;
  /** Mất kết nối từ lúc nào (khi hệ thống đã ghi nhận sự cố). */
  downSince: string | null;
  lastOkAt: string | null;
}

/** Trạng thái cho trang Kết nối Moodle: gọi trực tiếp 1 lần, không ghi gì vào DB. */
export async function getMoodleConnection(client?: MoodleClient): Promise<MoodleConnectionDto> {
  const state = await (
    await getDataSource()
  )
    .getRepository(MoodleConnectionState)
    .findOneBy({ id: MOODLE_CONNECTION_ID });
  const base = {
    siteName: null,
    release: null,
    siteUrl: moodleBrowserUrl(state?.siteUrl ?? null),
    downSince: state?.status === 'DOWN' ? state.since.toISOString() : null,
    lastOkAt: state?.lastOkAt?.toISOString() ?? null,
  };
  if (!client && !isMoodleConfigured()) {
    return { ...base, configured: false, ok: false, error: null };
  }
  try {
    const info = siteInfoSchema.parse(
      await (client ?? getMoodleClientFromEnv()).call('core_webservice_get_site_info', {}, PAGE),
    );
    return {
      ...base,
      configured: true,
      ok: true,
      siteName: info.sitename,
      release: info.release.split(' ')[0] ?? info.release,
      siteUrl: moodleBrowserUrl(info.siteurl ?? state?.siteUrl ?? null),
      downSince: null,
      error: null,
    };
  } catch (error) {
    return { ...base, configured: true, ok: false, error: describeMoodleError(error) };
  }
}
