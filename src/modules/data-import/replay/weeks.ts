/**
 * Tuần học của học kỳ chạy lại (Phase 16, docs/rules/09): tuần k = 7 ngày thứ k tính đều từ
 * `Term.startDate` (00:00 giờ Việt Nam), KHÔNG bỏ tuần nghỉ; `asOf` tuần k = 23:59:59 ngày cuối tuần k.
 * Hàm thuần.
 */
const DAY_MS = 24 * 3600 * 1000;
const WEEK_MS = 7 * DAY_MS;

export interface ReplayWeek {
  week: number;
  /** 00:00:00 ngày đầu tuần (giờ Việt Nam). */
  start: Date;
  /** 23:59:59 ngày cuối tuần (giờ Việt Nam) — mốc dữ liệu của lần đánh giá tuần này. */
  asOf: Date;
}

export function replayWeek(termStart: Date, week: number): ReplayWeek {
  if (!Number.isInteger(week) || week < 1) throw new Error(`Tuần không hợp lệ: ${week}`);
  const start = new Date(termStart.getTime() + (week - 1) * WEEK_MS);
  return { week, start, asOf: new Date(start.getTime() + WEEK_MS - 1000) };
}

/** Số tuần học của học kỳ: tuần cuối là tuần chứa ngày kết thúc. */
export function replayWeekCount(termStart: Date, termEnd: Date): number {
  const span = termEnd.getTime() - termStart.getTime();
  return span < 0 ? 0 : Math.floor(span / WEEK_MS) + 1;
}

/**
 * Các tuần phải chạy khi người dùng yêu cầu tuần `target`, đã chạy tới `done` (null = chưa chạy):
 * nhảy tuần → chạy bù lần lượt; cùng tuần → chạy lại; lùi tuần → lỗi (phải làm lại từ đầu).
 */
export function weeksToRun(
  done: number | null,
  target: number,
  total: number,
): { ok: true; weeks: number[] } | { ok: false; message: string } {
  if (!Number.isInteger(target) || target < 1) {
    return { ok: false, message: `Tuần phải là số nguyên từ 1 (nhận "${target}").` };
  }
  if (target > total) {
    return { ok: false, message: `Học kỳ chỉ có ${total} tuần — không chạy được tuần ${target}.` };
  }
  const last = done ?? 0;
  if (target < last) {
    return {
      ok: false,
      message: `Đã chạy tới tuần ${last}, DB đã có dữ liệu sau tuần ${target}. Muốn chạy lại tuần ${target}: làm lại từ đầu (--lam-lai) rồi chạy tới tuần ${target}.`,
    };
  }
  if (target === last) return { ok: true, weeks: [target] };
  return { ok: true, weeks: Array.from({ length: target - last }, (_, i) => last + i + 1) };
}
