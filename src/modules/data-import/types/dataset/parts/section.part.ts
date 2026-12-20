import { In } from 'typeorm';
import { SectionSourceCoverage } from '@/db/entities/section-source-coverage.entity';
import { DATASET_SOURCES, type DatasetSource } from '@/db/enums';
import { ensureCourses } from '../../../services/enrollment-sync';
import { deriveCourseCode } from '../../academic-row';
import { emptyLoad, keyOf, upsertByKey } from '../context';
import { parseWith, reject, take, toDate, type DatasetPart } from '../part';
import { optionalInstant, parseCount, parseKey, parseSectionCode, parseText } from '../values';

export interface SectionDatasetRow {
  sectionCode: string;
  courseId: string;
  courseName: string;
  derivedCode: boolean;
  termCode: string | null;
  source: DatasetSource;
  builderVersion: string | null;
  logFrom: string | null;
  logUntil: string | null;
  backupAt: string | null;
  attendanceExportedAt: string | null;
  gradebookExportedAt: string | null;
  plannedActivityCount: number | null;
}

/**
 * `lop-hoc-phan.csv` — 1 dòng / lớp học phần: học phần (tự tạo `Course` như bản 2) + nguồn phủ tới
 * đâu (`SectionSourceCoverage`). Mọi file khác của lô tham chiếu lớp học phần ở đây.
 */
export const sectionPart: DatasetPart<SectionDatasetRow> = {
  key: 'lop-hoc-phan',
  label: 'Lớp học phần',
  requiredColumns: ['ma_lop_hoc_phan', 'ten_hoc_phan'],
  optionalColumns: [
    'ma_hoc_phan',
    'hoc_ky',
    'nguon',
    'phien_ban_bo_ghep',
    'nhat_ky_tu',
    'nhat_ky_toi',
    'sao_luu_luc',
    'xuat_diem_danh_luc',
    'xuat_so_diem_luc',
    'so_bai_ca_ky',
  ],

  parseRow: (r) =>
    parseWith(() => {
      const sectionCode = take(parseSectionCode(r.ma_lop_hoc_phan));
      const given = (r.ma_hoc_phan ?? '').trim().toUpperCase();
      const courseId = given || deriveCourseCode(sectionCode);
      if (!/^[A-Z0-9._-]{2,20}$/.test(courseId)) {
        reject('INVALID_FORMAT', 'Mã học phần gồm 2–20 chữ cái hoặc chữ số.');
      }
      const courseName = take(parseText(r.ten_hoc_phan, 'Tên học phần', 150));
      if (!courseName) reject('INVALID_FORMAT', 'Tên học phần không được để trống.');
      const sourceText = (r.nguon ?? '').trim().toUpperCase() || 'TEACHER_FILES';
      const source = DATASET_SOURCES.find((s) => s === sourceText);
      if (!source) reject('INVALID_FORMAT', `Nguồn phải là ${DATASET_SOURCES.join(' hoặc ')}.`);
      const version = (r.phien_ban_bo_ghep ?? '').trim();
      const planned = (r.so_bai_ca_ky ?? '').trim();
      const row: SectionDatasetRow = {
        sectionCode,
        courseId,
        courseName,
        derivedCode: !given,
        termCode: (r.hoc_ky ?? '').trim().toUpperCase() || null,
        source,
        builderVersion: version ? take(parseKey(version, 'Phiên bản bộ ghép', 30)) : null,
        logFrom: take(optionalInstant(r.nhat_ky_tu)),
        logUntil: take(optionalInstant(r.nhat_ky_toi)),
        backupAt: take(optionalInstant(r.sao_luu_luc)),
        attendanceExportedAt: take(optionalInstant(r.xuat_diem_danh_luc)),
        gradebookExportedAt: take(optionalInstant(r.xuat_so_diem_luc)),
        plannedActivityCount: planned ? take(parseCount(planned, 'Số bài cả học kỳ')) : null,
      };
      if (row.logFrom && row.logUntil && row.logFrom > row.logUntil) {
        reject('OUT_OF_RANGE', 'Nhật ký "từ" sau nhật ký "tới".');
      }
      return row;
    }),

  uniqueKeys: (row) => [row.sectionCode],

  async checkReferences(rows, em, batch, ctx) {
    const term = await ctx.getTerm(em, batch);
    const errors = new Map<
      number,
      { reason: 'TERM_MISMATCH' | 'COURSE_MISMATCH'; detail: string }
    >();
    rows.forEach((row, i) => {
      if (row.termCode && row.termCode !== term.termId) {
        errors.set(i, {
          reason: 'TERM_MISMATCH',
          detail: `Cột học kỳ ghi ${row.termCode} nhưng đợt nhập chọn ${term.termId}.`,
        });
      } else if (batch.courseId && row.courseId !== batch.courseId) {
        errors.set(i, {
          reason: 'COURSE_MISMATCH',
          detail: `Lớp học phần thuộc học phần ${row.courseId} nhưng đợt nhập chọn học phần ${batch.courseId}.`,
        });
      }
    });
    return errors;
  },

  accept(row, ctx) {
    ctx.sections.set(row.sectionCode, {
      courseId: row.courseId,
      courseName: row.courseName,
      derivedCode: row.derivedCode,
      source: row.source,
    });
  },

  describe: (row) => ({
    courseId: row.courseId,
    courseName: row.courseName,
    derivedCode: row.derivedCode,
    sectionCode: row.sectionCode,
    studentId: '',
  }),

  async load(rows, em, batch) {
    const termId = batch.termId ?? '';
    await ensureCourses(em, rows);
    const existing = await em.find(SectionSourceCoverage, {
      where: { termId, sectionCode: In(rows.map((r) => r.sectionCode)) },
    });
    const result = emptyLoad();
    await upsertByKey(
      em,
      SectionSourceCoverage,
      'section_source_coverages',
      rows.map((r) => ({
        key: r.sectionCode,
        values: {
          termId,
          courseId: r.courseId,
          sectionCode: r.sectionCode,
          source: r.source,
          builderVersion: r.builderVersion,
          logFrom: toDate(r.logFrom),
          logUntil: toDate(r.logUntil),
          backupAt: toDate(r.backupAt),
          attendanceExportedAt: toDate(r.attendanceExportedAt),
          gradebookExportedAt: toDate(r.gradebookExportedAt),
          plannedActivityCount: r.plannedActivityCount,
        },
      })),
      existing,
      (e) => keyOf(e.sectionCode),
      batch,
      result,
    );
    return result;
  },
};
