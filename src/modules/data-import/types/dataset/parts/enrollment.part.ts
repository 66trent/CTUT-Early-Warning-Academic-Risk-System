import { In } from 'typeorm';
import { Enrollment } from '@/db/entities/enrollment.entity';
import {
  checkDatasetRows,
  describeStudentRow,
  emptyLoad,
  enrollmentsFor,
  type StudentRow,
} from '../context';
import { parseWith, take, toDate, type DatasetPart } from '../part';
import { optionalInstant, parseSectionCode, parseStudentId } from '../values';

export interface EnrollmentDatasetRow extends StudentRow {
  /** ISO — lúc ghi danh vào khóa Moodle; null = từ đầu học kỳ. */
  enrolledAt: string | null;
}

/**
 * `ghi-danh.csv` — danh sách sinh viên của lớp học phần + lúc ghi danh (câu hỏi #8, chốt
 * 2026-12-20: buổi / bài / tài liệu trước lúc ghi danh KHÔNG tính cho em). Tạo `Enrollment`.
 */
export const enrollmentPart: DatasetPart<EnrollmentDatasetRow> = {
  key: 'ghi-danh',
  label: 'Ghi danh',
  requiredColumns: ['ma_lop_hoc_phan', 'mssv'],
  optionalColumns: ['ghi_danh_luc'],

  parseRow: (r) =>
    parseWith(() => ({
      sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
      studentId: take(parseStudentId(r.mssv)),
      enrolledAt: take(optionalInstant(r.ghi_danh_luc)),
    })),

  uniqueKeys: (row) => [`${row.sectionCode}|${row.studentId}`],

  checkReferences: (rows, em, _batch, ctx) =>
    checkDatasetRows(
      rows,
      em,
      ctx,
      (r) => [r.studentId],
      () => null,
    ),

  describe: describeStudentRow,

  async load(rows, em, batch, ctx) {
    const enrollmentOf = await enrollmentsFor(em, batch, ctx, rows);
    const ids = rows.map((r) => enrollmentOf(r.sectionCode, r.studentId));
    const current = new Map(
      (
        await em.find(Enrollment, {
          select: { enrollmentId: true, enrolledAt: true, firstSeenBatchId: true },
          where: { enrollmentId: In(ids) },
        })
      ).map((e) => [e.enrollmentId, e]),
    );
    const result = emptyLoad();
    for (const [i, row] of rows.entries()) {
      const id = ids[i] ?? '';
      const before = current.get(id);
      const enrolledAt = toDate(row.enrolledAt);
      if ((before?.enrolledAt?.getTime() ?? null) !== (enrolledAt?.getTime() ?? null)) {
        await em.update(Enrollment, { enrollmentId: id }, { enrolledAt });
      }
      // Enrollment do lô tạo được đếm "thêm mới"; hoàn tác xóa qua Enrollment mồ côi.
      if (before?.firstSeenBatchId === batch.id) result.inserted += 1;
      else if ((before?.enrolledAt?.getTime() ?? null) !== (enrolledAt?.getTime() ?? null)) {
        result.updated += 1;
      } else result.unchanged += 1;
    }
    return result;
  },
};
