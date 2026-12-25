import { describe, expect, it } from 'vitest';
import type { CourseBackup } from '@/modules/data-import/teacher-files/backup';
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
import { audienceOf, guessGroupFromSection } from '@/modules/data-import/teacher-files/structure';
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
