import { describe, expect, it } from 'vitest';
import { parseAttendanceExport } from '@/modules/data-import/teacher-files/attendance';
import type { BackupModule, CourseBackup } from '@/modules/data-import/teacher-files/backup';
import { CheckList } from '@/modules/data-import/teacher-files/checks';
import {
  activityKeyOf,
  normalizeName,
  resourceKeyOf,
  sessionKeyOf,
  uniqueKey,
} from '@/modules/data-import/teacher-files/keys';
import { classifyDescription, parseLogs } from '@/modules/data-import/teacher-files/logs';
import { parseGradebook, parseGradeValue } from '@/modules/data-import/teacher-files/gradebook';
import { sheetKind } from '@/modules/data-import/teacher-files/read-files';
import { filePeople } from '@/modules/data-import/teacher-files/roster';
import {
  audienceOf,
  guessGroupFromSection,
  plausibleAdded,
  type SessionInfo,
  type StructureContext,
} from '@/modules/data-import/teacher-files/structure';
import { mapSessionColumns } from '@/modules/data-import/teacher-files/student-rows';
import {
  parseLogTime,
  parseSessionHeader,
  vnIso,
  vnWallClockToSeconds,
} from '@/modules/data-import/teacher-files/time';
import { parseXml, textOf } from '@/modules/data-import/teacher-files/xml';

/** Phần đọc nhỏ của lệnh ghép 4 file (Phase 15, docs/rules/12). */
const at = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0) =>
  vnWallClockToSeconds(y, mo, d, h, mi, s) ?? Number.NaN;

describe('Thời gian (giờ Việt Nam)', () => {
  it('ô nhật ký: d/m/yy, năm 4 số, không giây, YYYY-MM-DD; ô sai → null', () => {
    expect(parseLogTime('1/09/25, 08:00:00')).toBe(at(2025, 9, 1, 8));
    expect(parseLogTime('15/11/2025, 9:44')).toBe(at(2025, 11, 15, 9, 44));
    expect(parseLogTime('2025-11-15 09:44:36')).toBe(at(2025, 11, 15, 9, 44, 36));
    expect(parseLogTime('hôm qua')).toBeNull();
    expect(vnIso(at(2025, 9, 1, 8))).toBe('2025-09-01T08:00:00+07:00');
  });

  it('tiêu đề cột buổi của file điểm danh: tháng tiếng Anh (Sept), AM/PM', () => {
    expect(parseSessionHeader('10 Sept 2025 1.20PM All students')).toBe(at(2025, 9, 10, 13, 20));
    expect(parseSessionHeader('3 Dec 2025 12.05AM Nhóm 1')).toBe(at(2025, 12, 3, 0, 5));
    expect(parseSessionHeader('Taken sessions')).toBeNull();
  });

  it('tiêu đề cột buổi theo gói tiếng Việt của Moodle 4.1: "thg 1"', () => {
    expect(parseSessionHeader('7 thg 1 2026 7.00AM All students Buổi lý thuyết')).toBe(
      at(2026, 1, 7, 7),
    );
    expect(parseSessionHeader('10 thg 12 2026 1.20PM Nhóm 1')).toBe(at(2026, 12, 10, 13, 20));
    expect(parseSessionHeader('10 thg 13 2026 1.20PM Nhóm 1')).toBeNull();
  });
});

describe('Mã ổn định (docs/rules/10)', () => {
  it('tên chuẩn hóa: bỏ dấu, chữ thường, gộp khoảng trắng', () => {
    expect(normalizeName('  Bài  Thực hành   Buổi 3 ')).toBe('bai thuc hanh buoi 3');
    expect(normalizeName('Đề cương')).toBe('de cuong');
  });

  it('buổi / bài / tài liệu: ưu tiên ID number; không có thì ghép loại + tên + hạn', () => {
    const due = at(2025, 9, 24, 23, 59);
    expect(sessionKeyOf(at(2025, 9, 10, 13, 20), null)).toBe('2025-09-10T13:20');
    expect(sessionKeyOf(at(2025, 9, 10, 13, 20), 'nhom 1')).toBe('2025-09-10T13:20|nhom 1');
    expect(activityKeyOf('ASSIGNMENT', 'Các giao thức', due, '')).toBe(
      'ASSIGNMENT|cac giao thuc|2025-09-24T23:59',
    );
    expect(activityKeyOf('QUIZ', 'Giữa kỳ', 0, '')).toBe('QUIZ|giua ky|khong-han');
    expect(activityKeyOf('QUIZ', 'Giữa kỳ', 0, 'GK01')).toBe('GK01');
    expect(resourceKeyOf('URL', 'Link bài', '')).toBe('URL|link bai');
    expect(activityKeyOf('ASSIGNMENT', 'x'.repeat(200), due, '').length).toBeLessThanOrEqual(100);
  });

  it('gỡ trùng: lần đầu thêm phần phân biệt (nhóm), còn trùng thêm id Moodle', () => {
    const used = new Set<string>();
    expect(uniqueKey(used, 'URL|bai', 'nhom 1', 1, 150)).toEqual({
      key: 'URL|bai',
      changed: false,
    });
    expect(uniqueKey(used, 'URL|bai', 'nhom 2', 2, 150).key).toBe('URL|bai|nhom 2');
    expect(uniqueKey(used, 'URL|bai', 'nhom 2', 3, 150).key).toBe('URL|bai|cm3');
  });
});

describe('Nhật ký: phân loại theo cột Description (tiếng Anh, không phụ thuộc gói ngôn ngữ)', () => {
  it('nhận đúng loại, người thực hiện, hoạt động', () => {
    expect(
      classifyDescription("The user with id '26' viewed the course with id '39'."),
    ).toMatchObject({ kind: 'course_viewed', actorId: 26 });
    expect(
      classifyDescription(
        "The user with id '26' viewed the 'resource' activity with course module id '257'.",
      ),
    ).toMatchObject({ kind: 'module_viewed', actorId: 26, cmid: 257, moduleType: 'resource' });
    expect(
      classifyDescription('Student with id 26 took attendance with session id 500'),
    ).toMatchObject({ kind: 'attendance_self', actorId: 26 });
    expect(classifyDescription("The user with id '26' did something new.")).toMatchObject({
      kind: 'other',
      actorId: 26,
    });
  });

  it('file mới nhất trước được đảo lại theo giờ; dòng giờ hỏng được đếm', () => {
    const header = [
      'Time',
      'User full name',
      'Affected user',
      'Event context',
      'Component',
      'Event name',
      'Description',
      'Origin',
      'IP address',
    ];
    const row = (time: string, id: number) => [
      time,
      'A',
      '-',
      'Course',
      'System',
      'Course viewed',
      `The user with id '${id}' viewed the course with id '39'.`,
      'web',
      '',
    ];
    const parsed = parseLogs([
      header,
      row('2/09/25, 08:00:00', 2),
      row('x', 3),
      row('1/09/25, 08:00:00', 1),
    ]);
    expect(parsed.events.map((e) => e.actorId)).toEqual([1, 2]);
    expect(parsed.badTimeRows).toBe(1);
  });
});

describe('File xuất tiếng Việt của Moodle 4.1 (bản trường đang dùng)', () => {
  const logHeader = [
    'Thời gian',
    'Tên đầy đủ',
    'người dùng bị ảnh hưởng',
    'Bối cảnh của sự kiện',
    'thành phần',
    'Tên sự kiện',
    'Mô tả',
    'Nguyên thủy',
    'Địa chỉ giao thức mạng(IP)',
  ];

  it('nhật ký: nhãn cột tiếng Việt, mô tả ở dạng HTML (&#039;) vẫn nhận đúng sự kiện', () => {
    expect(sheetKind([logHeader])).toBe('logs');
    const { events } = parseLogs([
      logHeader,
      [
        '26/01/26, 09:00:05',
        'Giang Bùi Kim',
        '-',
        'Tài liệu: Tuần 1',
        'Tài liệu',
        'Đã xem mô-đun khóa học',
        'The user with id &#039;158&#039; viewed the &#039;resource&#039; activity with course module id &#039;7&#039;.',
        'web',
        '10.20.1.1',
      ],
    ]);
    expect(events).toMatchObject([
      { kind: 'module_viewed', actorId: 158, cmid: 7, moduleType: 'resource' },
    ]);
    expect(events[0]?.t).toBe(at(2026, 1, 26, 9, 0, 5));
  });

  it('sổ điểm: "Bài tập:Tên bài (Thực)" không có khoảng trắng sau dấu hai chấm', () => {
    const book = parseGradebook([
      [
        'Tên đệm và tên',
        'Họ',
        'Mã số ID',
        'Bài tập:Bài 1: Lệnh cơ bản (Thực)',
        'Tổng khóa học (Thực)',
      ],
      ['Giang', 'Bùi Kim', 'HTTT2411910', '7,50', 7.5],
    ]);
    expect(book.columns.map((c) => c.itemName)).toEqual(['Bài 1: Lệnh cơ bản', 'Tổng khóa học']);
    expect(book.rows[0]?.values[3]).toBe(7.5);
    expect(filePeople(book.rows)).toMatchObject([
      { id: 'HTTT2411910', firstName: 'Giang', lastName: 'Bùi Kim' },
    ]);
  });
});

describe('File điểm danh xuất từ giao diện Moodle 4.1', () => {
  const s1 = '25 thg 12 2026 1.45PM All students';
  const s2 = '25 thg 12 2026 2.10PM All students';
  const top = [['Khoá học', 'Khóa thử'], ['Nhóm', 'Tất cả thành viên'], []];
  const id = ['Họ', 'Tên đệm và tên', 'Student ID', 'Mã số ID'];
  const an = ['Bùi Chí', 'An', 12, 'CNTT2411904'];
  const thy = ['Bùi Thị Mỹ', 'Thy', 9, 'CNTT2411901'];

  it('em đứng đầu danh sách chưa có điểm danh buổi nào ("?") → vẫn nhận đúng dòng tiêu đề', () => {
    const att = parseAttendanceExport([
      ...top,
      // Ô tiêu đề gộp 2 cột (buổi + ghi chú) đọc ra 2 lần cùng nhãn.
      [...id, s1, s1, 'P', 'A'],
      [...an, '?', null, 0, 0],
      [...thy, 'P (2/2)', 'Self-recorded', 1, 0],
    ]);
    expect(att.identityHeaders).toEqual(id);
    expect(att.sessionStarts).toEqual([at(2026, 12, 25, 13, 45)]);
    expect(att.hasRemarks).toBe(true);
    expect(att.rows.map((r) => [r.identity.ma_so_id, r.cells[0]?.acronym])).toEqual([
      ['CNTT2411904', null],
      ['CNTT2411901', 'P'],
    ]);
    expect(att.rows[1]?.cells[0]?.remark).toBe('Self-recorded');
  });

  it('buổi chưa em nào được điểm danh vẫn là 1 cột buổi, không lẫn với cột ghi chú', () => {
    const att = parseAttendanceExport([
      ...top,
      [...id, s1, s1, s2, s2, 'P', 'A'],
      [...an, '?', null, '?', null, 0, 0],
      [...thy, '?', null, 'A (0/2)', 'system auto recorded', 0, 1],
    ]);
    expect(att.sessionHeaders).toEqual([s1, s2]);
    expect(att.hasRemarks).toBe(true);
    expect(att.rows[1]?.cells.map((c) => c.acronym)).toEqual([null, 'A']);
  });

  it('không tick "Include remarks": mỗi buổi 1 cột', () => {
    const att = parseAttendanceExport([
      ...top,
      [...id, s1, s2, 'P', 'A'],
      [...an, '?', '?', 0, 0],
      [...thy, 'P (2/2)', '?', 1, 0],
    ]);
    expect(att.sessionHeaders).toEqual([s1, s2]);
    expect(att.hasRemarks).toBe(false);
  });

  it('tiêu đề không đọc được giờ: bỏ qua các dòng toàn "?" khi tìm tiêu đề', () => {
    const att = parseAttendanceExport([
      ...top,
      [...id, 'Buổi 1', '', 'P', 'A'],
      [...an, '?', null, 0, 0],
      [...thy, 'P (2/2)', 'Self-recorded', 1, 0],
    ]);
    expect(att.identityHeaders).toEqual(id);
    expect(att.rows).toHaveLength(2);
  });
});

describe('Lúc thêm bài vào khóa', () => {
  const run = (m: Partial<BackupModule>, created?: number, firstUse?: number) => {
    const checks = new CheckList();
    const ctx = {
      checks,
      timeline: {
        created: new Map(created ? [[5, created]] : []),
        firstUse: new Map(firstUse ? [[5, firstUse]] : []),
      },
    } as unknown as StructureContext;
    const added = plausibleAdded({ cmid: 5, name: 'Bài 1', ...m } as BackupModule, ctx);
    return { added, warnings: checks.items.map((i) => i.code) };
  };
  const made = at(2026, 12, 25, 13, 46);
  const due = at(2027, 1, 1);

  it('Moodle tự điền giờ mở = 00:00 ngày tạo bài → vẫn lấy lúc tạo, không cảnh báo', () => {
    const opens = at(2026, 12, 25);
    expect(run({ added: made, opens, due })).toEqual({ added: made, warnings: [] });
  });

  it('giờ mở đặt lùi về ngày trước: tin lúc "đã tạo" trong nhật ký', () => {
    const opens = at(2026, 12, 20);
    expect(run({ added: made, opens, due }, made)).toEqual({ added: made, warnings: [] });
    expect(run({ added: made, opens, due })).toEqual({
      added: null,
      warnings: ['ADDED_IMPLAUSIBLE'],
    });
  });

  it('khóa khôi phục từ sao lưu khác: muộn hơn hạn hoặc lần dùng đầu → không tin', () => {
    expect(run({ added: made, opens: 0, due: at(2026, 12, 1) }).added).toBeNull();
    expect(run({ added: made, opens: 0, due }, made, at(2026, 12, 10)).added).toBeNull();
  });
});

describe('Bảng tính', () => {
  it('nhận diện file theo nội dung', () => {
    expect(
      sheetKind([
        [
          'Time',
          'User full name',
          'Affected user',
          'Event context',
          'Component',
          'Event name',
          'Description',
          'Origin',
          'IP address',
        ],
      ]),
    ).toBe('logs');
    expect(
      sheetKind([
        ['Course', 'X'],
        ['Last name', 'First name', '10 Sept 2025 1.20PM All students'],
        ['A', 'B', 'P (2/2)'],
      ]),
    ).toBe('attendance');
    expect(sheetKind([['First name', 'Last name', 'Quiz: Giữa kỳ (Real)']])).toBe('gradebook');
    expect(sheetKind([['abc']])).toBeNull();
  });

  it('ô điểm: dấu phẩy thập phân, "-" = chưa có điểm', () => {
    expect([
      parseGradeValue('8,5'),
      parseGradeValue(7),
      parseGradeValue('-'),
      parseGradeValue(null),
    ]).toEqual([8.5, 7, null, null]);
  });
});

describe('Sao lưu: XML và giới hạn truy cập', () => {
  it('đọc XML tối giản, $@NULL@$ = trống, giải mã thực thể', () => {
    const root = parseXml('<?xml version="1.0"?><a id="1"><b>x &amp; y</b><c>$@NULL@$</c><d/></a>');
    expect(root.attrs.id).toBe('1');
    expect([textOf(root, 'b'), textOf(root, 'c'), textOf(root, 'd')]).toEqual(['x & y', '', '']);
  });

  const backup = {
    groups: [
      { id: 11, name: 'Nhóm thực hành 1', idNumber: '' },
      { id: 12, name: 'Nhóm thực hành 2', idNumber: '' },
    ],
    groupings: [{ id: 5, name: 'Cả hai', groupIds: [11, 12] }],
  } as unknown as CourseBackup;

  it('nhóm / tổ nhóm / ngày mở / "hoặc" / phủ định', () => {
    const json = (o: unknown) => JSON.stringify(o);
    expect(audienceOf('', backup)).toEqual({ groupIds: null, dateFrom: null, unknown: [] });
    expect(
      audienceOf(
        json({
          op: '&',
          c: [
            { type: 'group', id: 11 },
            { type: 'date', d: '>=', t: 100 },
          ],
        }),
        backup,
      ),
    ).toEqual({ groupIds: [11], dateFrom: 100, unknown: [] });
    expect(
      audienceOf(
        json({
          op: '|',
          c: [
            { type: 'group', id: 11 },
            { type: 'group', id: 12 },
          ],
        }),
        backup,
      ).groupIds,
    ).toEqual([11, 12]);
    expect(
      audienceOf(json({ op: '&', c: [{ type: 'grouping', id: 5 }] }), backup).groupIds,
    ).toEqual([11, 12]);
    expect(
      audienceOf(json({ op: '!&', c: [{ type: 'group', id: 11 }] }), backup).unknown,
    ).toHaveLength(1);
    expect(audienceOf('{hỏng', backup).unknown).toHaveLength(1);
  });

  it('đoán nhóm theo tên mục chỉ khi khớp đúng 1 nhóm', () => {
    const groupInfos = backup.groups.map((g) => ({ ...g, key: normalizeName(g.name) }));
    expect(guessGroupFromSection('Thực hành nhóm 2', groupInfos)).toBe(12);
    expect(guessGroupFromSection('Bài giảng', groupInfos)).toBeNull();
  });
});

describe('Số buổi trong file điểm danh ít hơn sao lưu', () => {
  const session = (id: number, d: number, mo = 12): SessionInfo => ({
    id,
    key: `B${id}`,
    start: at(2026, mo, d, 7),
    end: at(2026, mo, d, 9),
    earlySeconds: 0,
    groupId: 0,
  });
  const sessions = [session(1, 4), session(2, 11), session(3, 18), session(4, 25)];
  const file = (starts: number[]) =>
    ({
      sessionHeaders: starts.map(String),
      sessionStarts: starts,
    }) as unknown as Parameters<typeof mapSessionColumns>[0];
  const run = (starts: number[], exportedAt: number | null) => {
    const checks = new CheckList();
    const columns = mapSessionColumns(file(starts), sessions, checks, exportedAt);
    return { keys: columns.map((c) => c?.key ?? null), items: checks.items };
  };
  const [s1, s2, s3] = sessions.map((s) => s.start) as [number, number, number, number];

  it('tải giữa kỳ, buổi còn lại chưa học: chỉ là thông tin', () => {
    const { keys, items } = run([s1, s2], at(2026, 12, 12));
    expect(keys).toEqual(['B1', 'B2']);
    expect(items.map((i) => [i.level, i.code])).toEqual([['INFO', 'SESSIONS_NOT_HELD_YET']]);
    expect(items[0]?.details).toEqual(['2 buổi']);
  });

  it('buổi đã học mà thiếu trong file: cần xem, nêu đúng buổi', () => {
    const { keys, items } = run([s1, s3], at(2026, 12, 20));
    expect(keys).toEqual(['B1', 'B3']);
    expect(items.map((i) => [i.level, i.code])).toEqual([
      ['WARN', 'SESSION_COUNT_MISMATCH'],
      ['INFO', 'SESSIONS_NOT_HELD_YET'],
    ]);
    expect(items[0]?.details[1]).toContain(vnIso(s2));
  });

  it('cột không khớp buổi nào, hoặc không biết giờ tải: cần xem', () => {
    const { keys, items } = run([s1, s2 + 3600], at(2026, 12, 1));
    expect(keys).toEqual(['B1', null]);
    expect(items[0]?.details[0]).toContain('1 cột không ghép được');
    expect(run([s1, s2], null).items.map((i) => i.level)).toEqual(['WARN']);
  });
});
