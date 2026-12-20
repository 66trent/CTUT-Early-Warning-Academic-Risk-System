/**
 * Ký hiệu điểm danh khi chạy lại bằng lệnh (Phase 16 — người dùng chốt 2026-12-20): ký hiệu đoán được
 * (cột `trang_thai`, mô tả, ký hiệu quen — cùng cách đoán của màn xem trước) → lệnh tự xác nhận;
 * không đoán được → dừng, người dùng thêm `--ky-hieu "<mã lớp>:<ký hiệu>=<P|L|E|A>"`. Hàm thuần.
 */
type Mark = 'P' | 'L' | 'E' | 'A';
const MARKS: readonly string[] = ['P', 'L', 'E', 'A'];

export interface StatusMapOverride {
  /** null = mọi lớp học phần. */
  sectionCode: string | null;
  acronym: string;
  mark: Mark;
}

/** `MA_LOP:X=A` hoặc `X=A` (mọi lớp học phần). Ký hiệu giữ nguyên hoa / thường như trong file. */
export function parseStatusMapOverride(text: string): StatusMapOverride {
  const match = /^\s*(?:([^:=]+):)?([^=]+)=\s*([PLEAplea])\s*$/.exec(text);
  const mark = match?.[3]?.toUpperCase();
  if (!match || !mark || !MARKS.includes(mark)) {
    throw new Error(
      `--ky-hieu "${text}" không hợp lệ. Dạng: "<mã lớp học phần>:<ký hiệu>=<P|L|E|A>" hoặc "<ký hiệu>=<P|L|E|A>".`,
    );
  }
  return {
    sectionCode: match[1] ? match[1].trim().toUpperCase() : null,
    acronym: (match[2] ?? '').trim(),
    mark: mark as Mark,
  };
}

export interface PendingStatusMap {
  sectionCode: string;
  acronym: string;
  description: string | null;
  suggested: Mark | null;
  confirmedMark: Mark | null;
}

/** Ký hiệu chưa xác nhận → trạng thái sẽ xác nhận (cờ `--ky-hieu` thắng gợi ý) + ký hiệu còn thiếu. */
export function resolveStatusMaps(
  items: readonly PendingStatusMap[],
  overrides: readonly StatusMapOverride[],
): {
  entries: { sectionCode: string; acronym: string; mark: Mark; source: 'flag' | 'guess' }[];
  unresolved: PendingStatusMap[];
} {
  const entries: { sectionCode: string; acronym: string; mark: Mark; source: 'flag' | 'guess' }[] =
    [];
  const unresolved: PendingStatusMap[] = [];
  for (const item of items) {
    if (item.confirmedMark) continue;
    const flag =
      overrides.find((o) => o.sectionCode === item.sectionCode && o.acronym === item.acronym) ??
      overrides.find((o) => o.sectionCode === null && o.acronym === item.acronym);
    const mark = flag?.mark ?? item.suggested;
    if (!mark) unresolved.push(item);
    else {
      entries.push({
        sectionCode: item.sectionCode,
        acronym: item.acronym,
        mark,
        source: flag ? 'flag' : 'guess',
      });
    }
  }
  return { entries, unresolved };
}
