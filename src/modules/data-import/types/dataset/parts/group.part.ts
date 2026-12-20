import { In } from 'typeorm';
import { SectionGroupMember } from '@/db/entities/section-group-member.entity';
import { SectionGroup } from '@/db/entities/section-group.entity';
import {
  checkDatasetRows,
  emptyLoad,
  enrollmentsFor,
  keyOf,
  type SectionRow,
  upsertByKey,
} from '../context';
import { parseWith, take, type DatasetPart } from '../part';
import { parseKey, parseSectionCode, parseStudentId, parseText } from '../values';

export interface GroupDatasetRow extends SectionRow {
  groupKey: string;
  groupName: string;
  /** null = dòng chỉ khai báo nhóm (chưa có thành viên). */
  studentId: string | null;
}

/**
 * `nhom.csv` — nhóm trong lớp học phần + thành viên (1 dòng / thành viên). Nạp lại chỉ thêm, không
 * xóa thành viên cũ (như bản 2 — giới hạn "đổi nhóm giữa kỳ", docs/rules/08).
 */
export const groupPart: DatasetPart<GroupDatasetRow> = {
  key: 'nhom',
  label: 'Nhóm',
  requiredColumns: ['ma_lop_hoc_phan', 'ma_nhom'],
  optionalColumns: ['ten_nhom', 'mssv'],

  parseRow: (r) =>
    parseWith(() => {
      const groupKey = take(parseKey(r.ma_nhom, 'Mã nhóm', 100));
      const student = (r.mssv ?? '').trim();
      return {
        sectionCode: take(parseSectionCode(r.ma_lop_hoc_phan)),
        groupKey,
        groupName: take(parseText(r.ten_nhom, 'Tên nhóm', 100)) ?? groupKey,
        studentId: student ? take(parseStudentId(student)) : null,
      };
    }),

  uniqueKeys: (row) => [keyOf(row.sectionCode, row.groupKey, row.studentId ?? '-')],

  consistency: (row) => ({
    key: keyOf(row.sectionCode, row.groupKey),
    value: row.groupName,
    message: `Nhóm ${row.groupKey} có 2 tên khác nhau trong file.`,
  }),

  checkReferences: (rows, em, _batch, ctx) =>
    checkDatasetRows(
      rows,
      em,
      ctx,
      (r) => (r.studentId ? [r.studentId] : []),
      () => null,
    ),

  accept(row, ctx) {
    const key = keyOf(row.sectionCode, row.groupKey);
    const members = ctx.groups.get(key) ?? new Set<string>();
    if (row.studentId) members.add(row.studentId);
    ctx.groups.set(key, members);
  },

  async load(rows, em, batch, ctx) {
    const termId = batch.termId ?? '';
    const result = emptyLoad();
    const groups = [...new Map(rows.map((r) => [keyOf(r.sectionCode, r.groupKey), r])).values()];
    const existing = await em.find(SectionGroup, {
      where: { termId, sectionCode: In(groups.map((g) => g.sectionCode)) },
    });
    const groupIds = await upsertByKey(
      em,
      SectionGroup,
      'section_groups',
      groups.map((g) => ({
        key: keyOf(g.sectionCode, g.groupKey),
        values: {
          termId,
          courseId: ctx.sections.get(g.sectionCode)?.courseId ?? '',
          sectionCode: g.sectionCode,
          groupKey: g.groupKey,
          groupName: g.groupName,
        },
      })),
      existing,
      (e) => keyOf(e.sectionCode, e.groupKey),
      batch,
      result,
    );
    const members = rows.flatMap((r) =>
      r.studentId
        ? [{ sectionCode: r.sectionCode, studentId: r.studentId, groupKey: r.groupKey }]
        : [],
    );
    if (members.length === 0) return result;
    const enrollmentOf = await enrollmentsFor(em, batch, ctx, members);
    const items = members.map((m) => {
      const groupId = groupIds.get(keyOf(m.sectionCode, m.groupKey)) ?? '';
      const enrollmentId = enrollmentOf(m.sectionCode, m.studentId);
      return { key: keyOf(groupId, enrollmentId), values: { groupId, enrollmentId } };
    });
    const current = await em.find(SectionGroupMember, {
      where: { groupId: In([...new Set(items.map((i) => i.values.groupId))]) },
    });
    await upsertByKey(
      em,
      SectionGroupMember,
      'section_group_members',
      items,
      current,
      (e) => keyOf(e.groupId, e.enrollmentId),
      batch,
      result,
    );
    return result;
  },
};
