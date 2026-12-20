import { type AttendanceMark } from '@/db/enums';
import { checkDatasetRows, emptyLoad, keyOf, type SectionRow } from '../context';
import { guessAttendanceMark, parseMark } from '../attendance-guess';
import { parseWith, reject, take, type DatasetPart } from '../part';
import { parseKey, parseSectionCode, parseText } from '../values';

export interface StatusMapDatasetRow extends SectionRow {
  acronym: string;
  description: string | null;
  /** Trạng thái file ghi (lệnh ghép đoán); null = chưa đoán được. */
  mark: AttendanceMark | null;
}

/**
 * `ky-hieu-diem-danh.csv` — ký hiệu điểm danh của khóa. KHÔNG ghi gì khi nạp: bảng ghép
 * `AttendanceStatusMap` chỉ có dòng khi Admin xác nhận ở màn xem trước (docs/rules/10).
 */
export const statusMapPart: DatasetPart<StatusMapDatasetRow> = {
  key: 'ky-hieu-diem-danh',
  label: 'Ký hiệu điểm danh',
  requiredColumns: ['ma_lop_hoc_phan', 'ky_hieu'],
  optionalColumns: ['mo_ta', 'trang_thai'],

  parseRow: (r) =>
    parseWith(() => {
      const mark = parseMark(r.trang_thai);
      if (mark === 'invalid') {
        reject('INVALID_FORMAT', `Trạng thái "${r.trang_thai ?? ''}" phải là P, L, E hoặc A.`);
      }
      return {
        sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
        acronym: take(parseKey(r.ky_hieu, 'Ký hiệu', 10)),
        description: take(parseText(r.mo_ta, 'Mô tả', 100)),
        mark,
      };
    }),

  uniqueKeys: (row) => [keyOf(row.sectionCode, row.acronym)],

  checkReferences: (rows, em, _batch, ctx) =>
    checkDatasetRows(
      rows,
      em,
      ctx,
      () => [],
      () => null,
    ),

  accept(row, ctx) {
    ctx.acronyms.set(keyOf(row.sectionCode, row.acronym), {
      sectionCode: row.sectionCode,
      acronym: row.acronym,
      description: row.description,
      suggested: row.mark ?? guessAttendanceMark(row.acronym, row.description),
    });
  },

  load(rows) {
    const result = emptyLoad();
    result.unchanged = rows.length;
    return Promise.resolve(result);
  },
};
