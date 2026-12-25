import { beforeAll, describe, expect, it } from 'vitest';
import { CheckList } from '@/modules/data-import/teacher-files/checks';
import type { LogEvent } from '@/modules/data-import/teacher-files/logs';
import { mergeTeacherFiles, type MergeInput } from '@/modules/data-import/teacher-files/merge';
import { readTeacherFiles } from '@/modules/data-import/teacher-files/read-files';
import { renderReport } from '@/modules/data-import/teacher-files/report';
import { checkSameCourse } from '@/modules/data-import/teacher-files/same-course';

/**
 * Lệnh ghép phải dừng khi 1 trong 4 file là của lớp khác, và không chặn oan file đúng
 * (docs/rules/12). Hai lớp mô phỏng HK2_2025 (Hệ điều hành, Trí tuệ nhân tạo) + bản diễn tập.
 */
const HDH = 'docs/du-lieu/HK2_2025/tep-giang-vien/010100089102';
const TTNT = 'docs/du-lieu/HK2_2025/tep-giang-vien/010100089601';
const DRILL = 'tests/fixtures/ghep-4-file';

let hdh: MergeInput;
let ttnt: MergeInput;
let drillByName: MergeInput;

beforeAll(async () => {
  const [a, b, c] = await Promise.all([
    readTeacherFiles(HDH),
    readTeacherFiles(TTNT),
    readTeacherFiles(DRILL, {
      backup: `${DRILL}/sao-luu.mbz`,
      attendance: `${DRILL}/diem-danh-chi-ten.xlsx`,
    }),
  ]);
  hdh = a.input;
  ttnt = b.input;
  drillByName = c.input;
}, 120_000);

function details(input: MergeInput): string[] {
  const checks = new CheckList();
  checkSameCourse(input, checks);
  return checks.items.flatMap((i) => i.details);
}

/** File của lớp Hệ điều hành nhưng danh sách sinh viên là của lớp Trí tuệ nhân tạo (1 lớp học cả 2 môn). */
const withStudentsOf = <T extends { identity: Record<string, string> }>(
  rows: T[],
  people: { identity: Record<string, string> }[],
): T[] =>
  rows.slice(0, people.length).map((r, i) => ({ ...r, identity: people[i]?.identity ?? {} }));

describe('File đúng lớp — không chặn', () => {
  it('bộ file đúng, kể cả file điểm danh thiếu cột mã', () => {
    expect(details(hdh)).toEqual([]);
    expect(details(ttnt)).toEqual([]);
    expect(details(drillByName)).toEqual([]);
  });

  it('sổ điểm chỉ tải 1 nhóm (20 em)', () => {
    const gradebook = { ...ttnt.gradebook, rows: ttnt.gradebook.rows.slice(0, 20) };
    expect(details({ ...ttnt, gradebook })).toEqual([]);
  });

  it('sổ điểm chỉ tải 1 bài + cột điểm danh + cột tổng', () => {
    const { columns } = ttnt.gradebook;
    const attendance = columns.find((c) => c.itemName === 'Điểm danh');
    const activity = columns.find((c) =>
      ttnt.backup.gradeItems.some((g) => g.itemModule === 'assign' && g.name === c.itemName),
    );
    const total = columns.find((c) => ttnt.backup.gradeItems.every((g) => g.name !== c.itemName));
    const few = [attendance, activity, total].filter((c) => c !== undefined);
    expect(few).toHaveLength(3);
    expect(details({ ...ttnt, gradebook: { ...ttnt.gradebook, columns: few } })).toEqual([]);
  });

  it('khóa dùng lại từ kỳ trước: nhật ký còn thao tác của 200 em khóa cũ', () => {
    const old = Array.from({ length: 200 }, (_, i): LogEvent => ({
      t: 1_700_000_000 + i,
      kind: 'course_viewed',
      actorId: 900_000 + i,
      affectedId: null,
      actorName: `Khóa Cũ ${i}`,
      cmid: null,
      moduleType: null,
      groupId: null,
      attemptId: null,
      gradeItemId: null,
      enrolMethod: null,
    }));
    const logs = { ...ttnt.logs, events: [...old, ...ttnt.logs.events] };
    expect(details({ ...ttnt, logs })).toEqual([]);
  });

  it('quá ít dữ liệu để so (2 sinh viên, 2 buổi) → không kết luận', () => {
    const attendance = {
      ...hdh.attendance,
      rows: hdh.attendance.rows.slice(0, 2),
      sessionStarts: hdh.attendance.sessionStarts.slice(0, 2),
    };
    expect(details({ ...ttnt, attendance })).toEqual([]);
  });
});

describe('Nhầm 1 file của lớp khác — LỖI, chỉ đúng file nhầm', () => {
  it.each([
    ['attendance', 'điểm danh'],
    ['gradebook', 'sổ điểm'],
    ['logs', 'nhật ký'],
    ['backup', 'sao lưu'],
  ] as const)('%s', (kind, label) => {
    const result = mergeTeacherFiles({ ...ttnt, [kind]: hdh[kind] });
    expect(result.checks.hasErrors).toBe(true);
    const item = result.checks.items.find((i) => i.code === 'FOREIGN_FILE');
    expect(item?.level).toBe('ERROR');
    expect(item?.details[0]).toBe(`Nhiều khả năng nhầm file ${label}`);
    const report = renderReport(result, {});
    expect(report).toContain('## Chưa ghi bộ dữ liệu');
    expect(report).not.toContain('## Bộ dữ liệu đã ghi');
  });

  it('file điểm danh thiếu cột mã + sổ điểm lớp khác: vẫn chỉ đúng sổ điểm', () => {
    expect(details({ ...drillByName, gradebook: hdh.gradebook })[0]).toBe(
      'Nhiều khả năng nhầm file sổ điểm',
    );
  });
});

describe('Cùng nhóm sinh viên học 2 môn — phải dựa vào nội dung khóa', () => {
  it('file điểm danh của môn kia: lộ ra ở giờ buổi học', () => {
    const attendance = {
      ...hdh.attendance,
      rows: withStudentsOf(hdh.attendance.rows, ttnt.attendance.rows),
    };
    const found = details({ ...ttnt, attendance });
    expect(found).toHaveLength(2);
    expect(found[1]).toContain('File điểm danh và sao lưu: chỉ 0/');
  });

  it('sổ điểm của môn kia: lộ ra ở tên bài', () => {
    const gradebook = {
      ...hdh.gradebook,
      rows: withStudentsOf(hdh.gradebook.rows, ttnt.gradebook.rows),
    };
    const found = details({ ...ttnt, gradebook });
    expect(found).toHaveLength(2);
    expect(found[1]).toContain('File sổ điểm và sao lưu: chỉ ');
  });
});

describe('Người chạy đã tự kiểm (--bo-qua-doi-chieu)', () => {
  it('hạ xuống "Cần xem", vẫn ghép và vẫn ghi vào báo cáo', () => {
    const result = mergeTeacherFiles(
      { ...ttnt, gradebook: hdh.gradebook },
      { acceptForeignFile: true },
    );
    expect(result.checks.hasErrors).toBe(false);
    expect(result.checks.items.find((i) => i.code === 'FOREIGN_FILE')?.level).toBe('WARN');
  });
});

it('mục FOREIGN_FILE chỉ có số đếm, không có tên hay mã sinh viên', () => {
  const text = details({ ...ttnt, attendance: hdh.attendance }).join('\n');
  expect(text).not.toMatch(/KTPM|CNTT|HTTT|KHMT|KHDL|@/);
});
