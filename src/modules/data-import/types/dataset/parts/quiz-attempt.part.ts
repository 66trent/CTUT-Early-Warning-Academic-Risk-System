import { In } from 'typeorm';
import { LmsQuizAttempt } from '@/db/entities/lms-quiz-attempt.entity';
import { LmsActivityType, QuizAttemptStatus } from '@/db/enums';
import {
  checkDatasetRows,
  describeStudentRow,
  emptyLoad,
  enrollmentsFor,
  keyOf,
  upsertByKey,
} from '../context';
import { parseWith, reject, take, toDate, type DatasetPart } from '../part';
import {
  optionalInstant,
  parseCount,
  parseInstant,
  parseKey,
  parseSectionCode,
  parseStudentId,
} from '../values';
import { type ActivityRefRow, activityIdsFor, checkActivityRef } from './activity-ref';

export interface QuizAttemptDatasetRow extends ActivityRefRow {
  attemptNumber: number;
  startedAt: string;
  /** null = đang làm (hoặc nộp sau mốc cắt của lệnh chạy lại). */
  submittedAt: string | null;
}

/**
 * `luot-trac-nghiem.csv` — lượt làm trắc nghiệm (từ nhật ký: bắt đầu, nộp — có giây). Không có
 * điểm từng lượt — điểm ở `diem-bai.csv` (`LmsGrade`). `lan_thu` = thứ tự bắt đầu của em với bài.
 */
export const quizAttemptPart: DatasetPart<QuizAttemptDatasetRow> = {
  key: 'luot-trac-nghiem',
  label: 'Lượt trắc nghiệm',
  requiredColumns: ['ma_lop_hoc_phan', 'mssv', 'ma_bai', 'lan_thu', 'bat_dau'],
  optionalColumns: ['nop_luc'],

  parseRow: (r) =>
    parseWith(() => {
      const attemptNumber = take(parseCount(r.lan_thu, 'Lần thứ'));
      if (attemptNumber < 1 || attemptNumber > 100)
        reject('OUT_OF_RANGE', 'Lần thứ phải từ 1 đến 100.');
      const row: QuizAttemptDatasetRow = {
        sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
        studentId: take(parseStudentId(r.mssv)),
        activityKey: take(parseKey(r.ma_bai, 'Mã bài', 100)),
        attemptNumber,
        startedAt: take(parseInstant(r.bat_dau ?? '')),
        submittedAt: take(optionalInstant(r.nop_luc)),
      };
      if (row.submittedAt && row.submittedAt < row.startedAt) {
        reject('OUT_OF_RANGE', 'Lúc nộp trước lúc bắt đầu.');
      }
      return row;
    }),

  uniqueKeys: (row) => [
    keyOf(row.sectionCode, row.studentId, row.activityKey, String(row.attemptNumber)),
  ],

  checkReferences: (rows, em, _batch, ctx) =>
    checkDatasetRows(
      rows,
      em,
      ctx,
      (r) => [r.studentId],
      (row) => {
        const ref = checkActivityRef(row, ctx, LmsActivityType.QUIZ);
        return 'error' in ref ? ref.error : null;
      },
    ),

  describe: describeStudentRow,

  async load(rows, em, batch, ctx) {
    const enrollmentOf = await enrollmentsFor(em, batch, ctx, rows);
    const activityOf = await activityIdsFor(em, batch, ctx, rows);
    const items = rows.map((r) => {
      const started = new Date(r.startedAt);
      const submitted = toDate(r.submittedAt);
      const values = {
        enrollmentId: enrollmentOf(r.sectionCode, r.studentId),
        activityId: activityOf(r.sectionCode, r.activityKey),
        attemptNumber: r.attemptNumber,
        startedAt: started,
        submittedAt: submitted,
        durationMinutes: submitted ? (submitted.getTime() - started.getTime()) / 60000 : null,
        status: submitted ? QuizAttemptStatus.SUBMITTED : QuizAttemptStatus.IN_PROGRESS,
      };
      return {
        key: keyOf(values.enrollmentId, values.activityId, String(values.attemptNumber)),
        values,
      };
    });
    const existing = await em.find(LmsQuizAttempt, {
      where: { activityId: In([...new Set(items.map((i) => i.values.activityId))]) },
    });
    const result = emptyLoad();
    await upsertByKey(
      em,
      LmsQuizAttempt,
      'lms_quiz_attempts',
      items,
      existing,
      (e) => keyOf(e.enrollmentId, e.activityId, String(e.attemptNumber)),
      batch,
      result,
    );
    return result;
  },
};
