import { In } from 'typeorm';
import { ClassSession } from '@/db/entities/class-session.entity';
import { SectionGroup } from '@/db/entities/section-group.entity';
import { formatVnDateTime } from '@/lib/dates';
import { isWithinTerm } from '../../academic-row';
import {
  checkDatasetRows,
  emptyLoad,
  keyOf,
  referenceMissing,
  type SectionRow,
  upsertByKey,
} from '../context';
import { parseWith, reject, take, toDate, type DatasetPart } from '../part';
import {
  optionalInstant,
  parseCount,
  parseInstant,
  parseKey,
  parseSectionCode,
  parseText,
} from '../values';

export interface SessionDatasetRow extends SectionRow {
  sessionKey: string;
  startAt: string;
  durationMinutes: number;
  groupKey: string | null;
  sourceCreatedAt: string | null;
  description: string | null;
  sourceRef: string | null;
}

/** `buoi-hoc.csv` — lịch buổi của lớp học phần (buổi theo nhóm ghi `ma_nhom`). */
export const sessionPart: DatasetPart<SessionDatasetRow> = {
  key: 'buoi-hoc',
  label: 'Buổi học',
  requiredColumns: ['ma_lop_hoc_phan', 'ma_buoi', 'bat_dau', 'thoi_luong_phut'],
  optionalColumns: ['ma_nhom', 'tao_luc', 'mo_ta', 'ma_nguon'],

  parseRow: (r) =>
    parseWith(() => {
      const duration = take(parseCount(r.thoi_luong_phut, 'Thời lượng (phút)'));
      if (duration < 1 || duration > 600) {
        reject('OUT_OF_RANGE', 'Thời lượng buổi phải từ 1 đến 600 phút.');
      }
      const group = (r.ma_nhom ?? '').trim();
      const ref = (r.ma_nguon ?? '').trim();
      return {
        sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
        sessionKey: take(parseKey(r.ma_buoi, 'Mã buổi', 100)),
        startAt: take(parseInstant(r.bat_dau ?? '')),
        durationMinutes: duration,
        groupKey: group ? take(parseKey(group, 'Mã nhóm', 100)) : null,
        sourceCreatedAt: take(optionalInstant(r.tao_luc)),
        description: take(parseText(r.mo_ta, 'Mô tả', 255)),
        sourceRef: ref ? take(parseKey(ref, 'Mã nguồn', 50)) : null,
      };
    }),

  uniqueKeys: (row) => [keyOf(row.sectionCode, row.sessionKey)],

  async checkReferences(rows, em, batch, ctx) {
    const term = await ctx.getTerm(em, batch);
    return checkDatasetRows(
      rows,
      em,
      ctx,
      () => [],
      (row) => {
        if (row.groupKey && !ctx.groups.has(keyOf(row.sectionCode, row.groupKey))) {
          return referenceMissing('Nhóm', row.groupKey, 'nhom.csv');
        }
        if (!isWithinTerm(new Date(row.startAt), term)) {
          return {
            reason: 'TERM_MISMATCH',
            detail: `Buổi bắt đầu ${formatVnDateTime(row.startAt)} nằm ngoài thời gian ${term.termName}.`,
          };
        }
        return null;
      },
    );
  },

  accept(row, ctx) {
    ctx.sessions.set(keyOf(row.sectionCode, row.sessionKey), { groupKey: row.groupKey });
  },

  async load(rows, em, batch, ctx) {
    const termId = batch.termId ?? '';
    const sections = [...new Set(rows.map((r) => r.sectionCode))];
    const groups = await em.find(SectionGroup, {
      select: { id: true, sectionCode: true, groupKey: true },
      where: { termId, sectionCode: In(sections) },
    });
    const groupId = new Map(groups.map((g) => [keyOf(g.sectionCode, g.groupKey), g.id]));
    const existing = await em.find(ClassSession, {
      where: { termId, sectionCode: In(sections) },
    });
    const result = emptyLoad();
    await upsertByKey(
      em,
      ClassSession,
      'class_sessions',
      rows.map((r) => ({
        key: keyOf(r.sectionCode, r.sessionKey),
        values: {
          termId,
          courseId: ctx.sections.get(r.sectionCode)?.courseId ?? '',
          sectionCode: r.sectionCode,
          sessionKey: r.sessionKey,
          startAt: new Date(r.startAt),
          durationMinutes: r.durationMinutes,
          groupId: r.groupKey ? (groupId.get(keyOf(r.sectionCode, r.groupKey)) ?? null) : null,
          sourceCreatedAt: toDate(r.sourceCreatedAt),
          description: r.description,
          sourceRef: r.sourceRef,
        },
      })),
      existing,
      (e) => keyOf(e.sectionCode, e.sessionKey),
      batch,
      result,
    );
    return result;
  },
};
