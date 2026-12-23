/**
 * Báo cáo kiểm tra chéo dạng Markdown (đọc bằng mắt, gửi kèm khi hỏi lại giảng viên). Có thể có
 * họ tên người KHÔNG có trong file điểm danh để giảng viên nhận ra — báo cáo chỉ lưu ở máy
 * (`du-lieu-that/`), không nạp vào hệ thống.
 */
import type { CheckItem } from './checks';
import { DATASET_FILE_KEYS, type DatasetTables } from './dataset-files';
import type { MergeResult } from './merge';
import { vnIso } from './time';

const LEVEL_LABEL: Record<CheckItem['level'], string> = {
  ERROR: 'LỖI — phải xử lý trước khi nạp',
  WARN: 'Cần xem',
  INFO: 'Thông tin',
};

const when = (t: number | null) => (t ? vnIso(t).replace('T', ' ').slice(0, 16) : '—');

function countTable(tables: DatasetTables): string[] {
  return [
    '| File | Số dòng |',
    '|---|---:|',
    ...DATASET_FILE_KEYS.map((k) => `| \`${k}.csv\` | ${tables[k].length} |`),
  ];
}

function checkSection(items: CheckItem[], level: CheckItem['level']): string[] {
  const list = items.filter((i) => i.level === level);
  if (!list.length) return [];
  const lines = [`## ${LEVEL_LABEL[level]} (${list.length})`, ''];
  for (const item of list) {
    lines.push(`### ${item.title}`, '', `Mã: \`${item.code}\``, '');
    const shown = item.details.slice(0, 50);
    lines.push(...shown.map((d) => `- ${d}`));
    if (item.details.length > shown.length)
      lines.push(`- … và ${item.details.length - shown.length} mục nữa`);
    lines.push('');
  }
  return lines;
}

/** Báo cáo Markdown của 1 lần ghép. */
export function renderReport(result: MergeResult, sources: Record<string, string>): string {
  const s = result.summary;
  const items = result.checks.items;
  const ids = (x: string) =>
    x === 'ID_COLUMN' ? 'cột mã trong file điểm danh' : 'ghép theo họ tên';
  return [
    `# Báo cáo kiểm tra chéo — ${s.courseName}`,
    '',
    `Mã lớp học phần: **${s.sectionCode}** · Moodle ${s.moodleRelease || '?'} · bộ ghép ${result.tables['lop-hoc-phan'][0]?.phien_ban_bo_ghep ?? ''}`,
    '',
    '## Nguồn',
    '',
    ...Object.entries(sources).map(([k, v]) => `- ${k}: \`${v}\``),
    `- Sao lưu lúc: ${when(s.backupAt)} · nhật ký phủ ${when(s.logFrom)} → ${when(s.logUntil)} (${s.logEvents} sự kiện) · sổ điểm tải lúc ${when(s.gradebookAt)}`,
    '',
    '## Đối chiếu số lượng',
    '',
    '| Mục | Số |',
    '|---|---:|',
    `| Sinh viên trong file điểm danh | ${s.attendanceStudents} |`,
    `| Dòng sổ điểm | ${s.gradebookStudents} |`,
    `| Buổi trong sao lưu / cột buổi trong file điểm danh | ${s.sessions} / ${s.attendanceColumns} |`,
    `| Bài (trắc nghiệm + nộp bài) | ${s.activities} |`,
    `| Tài liệu | ${s.resources} |`,
    `| Nhóm | ${s.groups} |`,
    '',
    `MSSV lấy từ: ${ids(s.idSource)}; id Moodle trong nhật ký ghép bằng: ${ids(s.internalIdSource)}.`,
    '',
    ...(items.length ? [] : ['Không có vấn đề nào.', '']),
    ...checkSection(items, 'ERROR'),
    ...checkSection(items, 'WARN'),
    ...checkSection(items, 'INFO'),
    ...(result.checks.hasErrors
      ? ['## Chưa ghi bộ dữ liệu', '', 'Còn mục LỖI ở trên — sửa rồi chạy lại lệnh ghép.', '']
      : ['## Bộ dữ liệu đã ghi', '', ...countTable(result.tables), '']),
  ].join('\n');
}
