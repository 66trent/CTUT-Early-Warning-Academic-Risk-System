import { In } from 'typeorm';
import { DailyActivity } from '@/db/entities/daily-activity.entity';
import {
  checkDatasetRows,
  describeStudentRow,
  emptyLoad,
  enrollmentsFor,
  keyOf,
  type StudentRow,
  upsertByKey,
} from '../context';
import { parseWith, reject, take, toDate, type DatasetPart } from '../part';
import {
  optionalInstant,
  parseCount,
  parseIsoDate,
  parseSectionCode,
  parseStudentId,
} from '../values';

export interface DailyActivityDatasetRow extends StudentRow {
  activityDate: string;
  learningActions: number;
  courseViews: number;
  attendanceActions: number;
  totalEvents: number;
  firstLearningAt: string | null;
  lastLearningAt: string | null;
}

/**
 * `truy-cap-ngay.csv` — tổng hợp nhật ký khóa theo em × ngày giờ Việt Nam (chỉ ngày có sự kiện).
 * Thao tác học / xem trang khóa / điểm danh là 3 nhóm tách rời, cộng không vượt tổng sự kiện.
 */
export const dailyActivityPart: DatasetPart<DailyActivityDatasetRow> = {
  key: 'truy-cap-ngay',
  label: 'Truy cập theo ngày',
  requiredColumns: [
    'ma_lop_hoc_phan',
    'mssv',
    'ngay',
    'thao_tac_hoc',
    'xem_trang_khoa',
    'thao_tac_diem_danh',
    'tong_su_kien',
  ],
  optionalColumns: ['hoc_dau_luc', 'hoc_cuoi_luc'],

  parseRow: (r) =>
    parseWith(() => {
      const row: DailyActivityDatasetRow = {
        sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
        studentId: take(parseStudentId(r.mssv)),
        activityDate: take(parseIsoDate(r.ngay ?? '')),
        learningActions: take(parseCount(r.thao_tac_hoc, 'Thao tác học')),
        courseViews: take(parseCount(r.xem_trang_khoa, 'Xem trang khóa')),
        attendanceActions: take(parseCount(r.thao_tac_diem_danh, 'Thao tác điểm danh')),
        totalEvents: take(parseCount(r.tong_su_kien, 'Tổng sự kiện')),
        firstLearningAt: take(optionalInstant(r.hoc_dau_luc)),
        lastLearningAt: take(optionalInstant(r.hoc_cuoi_luc)),
      };
      if (row.totalEvents < 1) reject('OUT_OF_RANGE', 'Chỉ ghi ngày có ít nhất 1 sự kiện.');
      if (row.learningActions + row.courseViews + row.attendanceActions > row.totalEvents) {
        reject('OUT_OF_RANGE', 'Thao tác học + xem trang khóa + điểm danh vượt tổng sự kiện.');
      }
      if (row.firstLearningAt && row.lastLearningAt && row.lastLearningAt < row.firstLearningAt) {
        reject('OUT_OF_RANGE', 'Thao tác học cuối trước thao tác học đầu.');
      }
      return row;
    }),

  uniqueKeys: (row) => [keyOf(row.sectionCode, row.studentId, row.activityDate)],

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
    const items = rows.map((r) => {
      const values = {
        enrollmentId: enrollmentOf(r.sectionCode, r.studentId),
        activityDate: r.activityDate,
        learningActions: r.learningActions,
        courseViews: r.courseViews,
        attendanceActions: r.attendanceActions,
        totalEvents: r.totalEvents,
        firstLearningAt: toDate(r.firstLearningAt),
        lastLearningAt: toDate(r.lastLearningAt),
      };
      return { key: keyOf(values.enrollmentId, values.activityDate), values };
    });
    const existing = await em.find(DailyActivity, {
      where: {
        enrollmentId: In([...new Set(items.map((i) => i.values.enrollmentId))]),
        activityDate: In([...new Set(items.map((i) => i.values.activityDate))]),
      },
    });
    const result = emptyLoad();
    await upsertByKey(
      em,
      DailyActivity,
      'daily_activities',
      items,
      existing,
      (e) => keyOf(e.enrollmentId, e.activityDate),
      batch,
      result,
    );
    return result;
  },
};
