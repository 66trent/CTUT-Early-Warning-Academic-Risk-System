import { In } from 'typeorm';
import { ClassSession } from '@/db/entities/class-session.entity';
import { SessionAttendance } from '@/db/entities/session-attendance.entity';
import { type AttendanceMark } from '@/db/enums';
import { type RowError } from '../../definition';
import {
  checkDatasetRows,
  describeStudentRow,
  emptyLoad,
  enrollmentsFor,
  keyOf,
  notInAudience,
  referenceMissing,
  type StudentRow,
  upsertByKey,
} from '../context';
import { parseWith, take, toDate, type DatasetPart } from '../part';
import { optionalInstant, parseFlag, parseKey, parseSectionCode, parseStudentId } from '../values';

export interface AttendanceDatasetRow extends StudentRow {
  sessionKey: string;
  acronym: string;
  recordedAt: string | null;
  selfMarked: boolean | null;
  offCampus: boolean | null;
}

const unmapped = (row: AttendanceDatasetRow, detail: string): RowError => ({
  reason: 'UNMAPPED_STATUS',
  detail: `Ký hiệu "${row.acronym}" của lớp ${row.sectionCode} ${detail}`,
});

/**
 * `diem-danh-buoi.csv` — trạng thái điểm danh từng em × buổi. Ô trống = chưa điểm danh → lệnh ghép
 * KHÔNG ghi dòng. Ký hiệu phải được Admin xác nhận (`AttendanceStatusMap`) trước khi nạp.
 */
export const attendancePart: DatasetPart<AttendanceDatasetRow> = {
  key: 'diem-danh-buoi',
  label: 'Điểm danh từng buổi',
  requiredColumns: ['ma_lop_hoc_phan', 'mssv', 'ma_buoi', 'ky_hieu'],
  optionalColumns: ['ghi_luc', 'tu_bam', 'ngoai_mang_truong'],

  parseRow: (r) =>
    parseWith(() => ({
      sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
      studentId: take(parseStudentId(r.mssv)),
      sessionKey: take(parseKey(r.ma_buoi, 'Mã buổi', 100)),
      acronym: take(parseKey(r.ky_hieu, 'Ký hiệu (ô trống = chưa điểm danh, bỏ dòng)', 10)),
      recordedAt: take(optionalInstant(r.ghi_luc)),
      selfMarked: take(parseFlag(r.tu_bam)),
      offCampus: take(parseFlag(r.ngoai_mang_truong)),
    })),

  uniqueKeys: (row) => [keyOf(row.sectionCode, row.studentId, row.sessionKey)],

  async checkReferences(rows, em, batch, ctx) {
    const confirmed = await ctx.getConfirmedMarks(em, batch);
    return checkDatasetRows(
      rows,
      em,
      ctx,
      (r) => [r.studentId],
      (row) => {
        const session = ctx.sessions.get(keyOf(row.sectionCode, row.sessionKey));
        if (!session) return referenceMissing('Buổi', row.sessionKey, 'buoi-hoc.csv');
        if (
          session.groupKey &&
          !ctx.inAudience(
            row.sectionCode,
            { groups: [session.groupKey], students: [] },
            row.studentId,
          )
        ) {
          return notInAudience(row.studentId, `buổi ${row.sessionKey} (nhóm ${session.groupKey})`);
        }
        const key = keyOf(row.sectionCode, row.acronym);
        if (confirmed.has(key)) return null;
        if (ctx.loading) return unmapped(row, 'chưa được xác nhận.');
        return ctx.acronyms.has(key)
          ? null
          : unmapped(row, 'không có trong ky-hieu-diem-danh.csv.');
      },
    );
  },

  describe: describeStudentRow,

  async load(rows, em, batch, ctx) {
    const termId = batch.termId ?? '';
    const confirmed = await ctx.getConfirmedMarks(em, batch);
    const enrollmentOf = await enrollmentsFor(em, batch, ctx, rows);
    const sessions = await em.find(ClassSession, {
      select: { id: true, sectionCode: true, sessionKey: true },
      where: { termId, sectionCode: In([...new Set(rows.map((r) => r.sectionCode))]) },
    });
    const sessionId = new Map(sessions.map((s) => [keyOf(s.sectionCode, s.sessionKey), s.id]));
    const items = rows.map((r) => {
      const values = {
        enrollmentId: enrollmentOf(r.sectionCode, r.studentId),
        sessionId: sessionId.get(keyOf(r.sectionCode, r.sessionKey)) ?? '',
        mark: confirmed.get(keyOf(r.sectionCode, r.acronym)) as AttendanceMark,
        rawAcronym: r.acronym,
        recordedAt: toDate(r.recordedAt),
        selfMarked: r.selfMarked,
        offCampus: r.offCampus,
      };
      return { key: keyOf(values.enrollmentId, values.sessionId), values };
    });
    const existing = await em.find(SessionAttendance, {
      where: { sessionId: In([...new Set(items.map((i) => i.values.sessionId))]) },
    });
    const result = emptyLoad();
    await upsertByKey(
      em,
      SessionAttendance,
      'session_attendances',
      items,
      existing,
      (e) => keyOf(e.enrollmentId, e.sessionId),
      batch,
      result,
    );
    return result;
  },
};
