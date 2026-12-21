import { describe, expect, it } from 'vitest';
import { DataStatus, LmsActivityType, Severity } from '@/db/enums';
import { fasterThanMedian } from '@/modules/rule-engine/evaluator/v3/rules/lms-08';
import { type ActivityInput } from '@/modules/rule-engine/evaluator/v3/types';
import {
  activity,
  addDays,
  addHours,
  attempt,
  evaluateV3,
  factsOf,
  hitOf,
  member,
  ME,
  PEER,
  vn,
} from '../../../helpers/evaluator-v3-fixtures';

const LMS = ['LMS-02', 'LMS-04', 'LMS-05', 'LMS-06', 'LMS-07', 'LMS-08'];
const ASOF = vn('2026-04-30', '12:00');

/** n bài nộp, hạn 23:59 mỗi thứ Bảy từ 10/01/2026. */
function assignments(n: number, over: Partial<ActivityInput> = {}): ActivityInput[] {
  return Array.from({ length: n }, (_, i) =>
    activity(`a${String(i + 1).padStart(2, '0')}`, {
      dueAt: addDays(vn('2026-01-10', '23:59'), 7 * i),
      ...over,
    }),
  );
}

const submitted = (a: ActivityInput, hoursBeforeDue: number) => ({
  activityId: a.activityId,
  submittedAt: addHours(a.dueAt ?? ASOF, -hoursBeforeDue),
  firstSubmittedAt: null,
});

describe('LMS-02 (bộ 3): điểm bài thấp', () => {
  const acts = assignments(3);
  /** Mặc định chấm 2 ngày sau hạn; `gradedAt` trả `null` = không rõ lúc chấm. */
  const graded = (
    scores: number[],
    gradedAt: (a: ActivityInput, i: number) => Date | null = (a) => addDays(a.dueAt ?? ASOF, 2),
  ) => ({
    submissions: acts.map((a) => submitted(a, 5)),
    grades: acts.map((a, i) => ({
      activityId: a.activityId,
      score: scores[i] ?? 0,
      maxScore: null,
      gradedAt: gradedAt(a, i),
    })),
  });

  it('Σp = 15000 (đúng 50%) → không báo', () => {
    const ev = evaluateV3(
      { asOf: ASOF, section: { activities: acts }, me: graded([5, 5, 5]) },
      LMS,
    );
    expect(hitOf(ev, 'LMS-02')).toBeNull();
  });

  it('Σp = 14999 → Trung bình', () => {
    const ev = evaluateV3(
      { asOf: ASOF, section: { activities: acts }, me: graded([5, 5, 4.999]) },
      LMS,
    );
    expect(hitOf(ev, 'LMS-02')?.severity).toBe(Severity.MEDIUM);
    expect(hitOf(ev, 'LMS-02')?.inputSnapshot).toMatchObject({ sumBasisPoints: 14999, quizzes: 0 });
  });

  it('mới 2 bài có điểm → chưa xét; điểm không rõ lúc chấm bị bỏ', () => {
    const ev = evaluateV3(
      {
        asOf: ASOF,
        section: { activities: acts },
        me: graded([1, 1, 1], (a, i) => (i === 2 ? null : addDays(a.dueAt ?? ASOF, 2))),
      },
      LMS,
    );
    expect(hitOf(ev, 'LMS-02')).toBeNull();
  });

  it('điểm chấm sau mốc chưa được dùng (chống rò rỉ thời gian)', () => {
    const late = addDays(ASOF, 1);
    const ev = evaluateV3(
      { asOf: ASOF, section: { activities: acts }, me: graded([1, 1, 1], () => late) },
      LMS,
    );
    expect(hitOf(ev, 'LMS-02')).toBeNull();
  });
});

describe('LMS-04 (bộ 3): nộp trễ nhiều', () => {
  const acts = assignments(7);
  it('S = 2, N = 6 (33%) → Thấp', () => {
    const subs = acts.slice(0, 6).map((a, i) => submitted(a, i < 2 ? -3 : 3));
    const ev = evaluateV3(
      { asOf: ASOF, section: { activities: acts }, me: { submissions: subs } },
      LMS,
    );
    expect(hitOf(ev, 'LMS-04')?.severity).toBe(Severity.LOW);
    expect(hitOf(ev, 'LMS-04')?.inputSnapshot).toMatchObject({ lateCount: 2, submitted: 6 });
  });

  it('S = 2, N = 7 (28,6%) → không báo', () => {
    const subs = acts.map((a, i) => submitted(a, i < 2 ? -3 : 3));
    const ev = evaluateV3(
      { asOf: ASOF, section: { activities: acts }, me: { submissions: subs } },
      LMS,
    );
    expect(hitOf(ev, 'LMS-04')).toBeNull();
  });

  it('trắc nghiệm làm sau hạn không tính là nộp trễ', () => {
    const quizzes = assignments(3, { activityType: LmsActivityType.QUIZ });
    const attempts = quizzes.map((q) => attempt(q.activityId, addHours(q.dueAt ?? ASOF, 2), 600));
    const ev = evaluateV3({ asOf: ASOF, section: { activities: quizzes }, me: { attempts } }, LMS);
    expect(hitOf(ev, 'LMS-04')).toBeNull();
  });
});

describe('LMS-05 (bộ 3): bỏ bài', () => {
  it('B = 2, D = 10 (đúng 20%) → Trung bình', () => {
    const acts = assignments(10);
    const subs = acts.slice(2).map((a) => submitted(a, 5));
    const ev = evaluateV3(
      { asOf: ASOF, section: { activities: acts }, me: { submissions: subs } },
      LMS,
    );
    expect(hitOf(ev, 'LMS-05')?.severity).toBe(Severity.MEDIUM);
    expect(hitOf(ev, 'LMS-05')?.reason).toBe('Đã bỏ 2/10 bài đến hạn (gần nhất: Bài a02).');
  });

  it('B = 2, D = 11 → không báo', () => {
    const acts = assignments(11);
    const subs = acts.slice(2).map((a) => submitted(a, 5));
    const ev = evaluateV3(
      { asOf: ASOF, section: { activities: acts }, me: { submissions: subs } },
      LMS,
    );
    expect(hitOf(ev, 'LMS-05')).toBeNull();
  });

  it('chỉ 1 bài đến hạn → nhóm bài MISSING, không chạy luật bài', () => {
    const acts = [...assignments(1), activity('later', { dueAt: addDays(ASOF, 10) })];
    const f = factsOf({ asOf: ASOF, section: { activities: acts } });
    expect(f.lms.status).toBe(DataStatus.MISSING);
    expect(evaluateV3({ asOf: ASOF, section: { activities: acts } }, LMS).triggers).toEqual([]);
  });

  it('lớp chỉ có 1 bài cả học kỳ → nhóm bài NOT_APPLICABLE', () => {
    const f = factsOf({ asOf: ASOF, section: { activities: assignments(1) } });
    expect(f.lms.status).toBe(DataStatus.NOT_APPLICABLE);
  });
});

describe('LMS-06 (bộ 3): bỏ bài liên tiếp', () => {
  const acts = assignments(4);
  it('2 bài cuối bỏ → Trung bình', () => {
    const subs = acts.slice(0, 2).map((a) => submitted(a, 5));
    const ev = evaluateV3(
      { asOf: ASOF, section: { activities: acts }, me: { submissions: subs } },
      LMS,
    );
    expect(hitOf(ev, 'LMS-06')?.severity).toBe(Severity.MEDIUM);
  });

  it('bỏ, nộp trễ, bỏ → chuỗi 1, không báo', () => {
    const subs = [submitted(acts[0], 5), submitted(acts[2], -10)];
    const ev = evaluateV3(
      { asOf: ASOF, section: { activities: acts }, me: { submissions: subs } },
      LMS,
    );
    expect(hitOf(ev, 'LMS-06')).toBeNull();
  });
});

describe('LMS-07 (bộ 3): nộp sát giờ chót', () => {
  const open = (a: ActivityInput, hours: number) => ({
    ...a,
    opensAt: addHours(a.dueAt ?? ASOF, -hours),
  });
  it('4 bài, 3 nộp trong 2 giờ cuối (75%) → Thấp', () => {
    const acts = assignments(4).map((a) => open(a, 72));
    const subs = acts.map((a, i) => submitted(a, i < 3 ? 1 : 30));
    const ev = evaluateV3(
      { asOf: ASOF, section: { activities: acts }, me: { submissions: subs } },
      LMS,
    );
    expect(hitOf(ev, 'LMS-07')?.severity).toBe(Severity.LOW);
    expect(hitOf(ev, 'LMS-07')?.inputSnapshot).toMatchObject({ closeToDeadline: 3, onTime: 4 });
  });

  it('bài mở 23 giờ bị loại → còn 3 bài đủ điều kiện → không xét', () => {
    const acts = assignments(4).map((a, i) => open(a, i === 0 ? 23 : 72));
    const subs = acts.map((a) => submitted(a, 1));
    const ev = evaluateV3(
      { asOf: ASOF, section: { activities: acts }, me: { submissions: subs } },
      LMS,
    );
    expect(hitOf(ev, 'LMS-07')).toBeNull();
  });
});

describe('LMS-08 (bộ 3): làm trắc nghiệm quá nhanh', () => {
  const quizzes = assignments(2, { activityType: LmsActivityType.QUIZ });
  /** 4 bạn làm 400 giây mỗi bài; em làm `mine` giây. */
  const scenario = (mine: number, peers = 4) => {
    const others = Array.from({ length: peers }, (_, i) =>
      member(`E-${i}`, {
        attempts: quizzes.map((q) => attempt(q.activityId, addHours(q.dueAt ?? ASOF, -30), 400)),
      }),
    );
    return evaluateV3(
      {
        asOf: ASOF,
        section: { activities: quizzes, members: [member(ME), member(PEER), ...others] },
        me: {
          attempts: quizzes.map((q) => attempt(q.activityId, addHours(q.dueAt ?? ASOF, -20), mine)),
        },
      },
      LMS,
    );
  };

  it('100 × t = 25 × trung vị → không báo (cần nhỏ hơn hẳn)', () => {
    expect(hitOf(scenario(100), 'LMS-08')).toBeNull();
  });

  it('nhanh hơn 1/4 trung vị ở 2 bài → Thấp', () => {
    expect(hitOf(scenario(99), 'LMS-08')?.severity).toBe(Severity.LOW);
  });

  it('chỉ 4 em nộp → không xét bài đó', () => {
    expect(hitOf(scenario(10, 3), 'LMS-08')).toBeNull();
  });

  it('trung vị số lượt chẵn = trung bình 2 giá trị giữa', () => {
    expect(fasterThanMedian(49, [10, 100, 300, 900], 25)).toBe(true);
    expect(fasterThanMedian(50, [10, 100, 300, 900], 25)).toBe(false);
  });
});

describe('Nhóm bài bộ 3: hạn của em', () => {
  it('trắc nghiệm không hạn: đến hạn khi ≥ 50% lớp nộp VÀ qua 3 ngày từ lượt đầu', () => {
    const quiz = activity('q1', { activityType: LmsActivityType.QUIZ, dueAt: null });
    const start = vn('2026-02-02', '08:00');
    const peerAttempt = attempt('q1', start, 600);
    const section = {
      activities: [
        quiz,
        activity('a1', { dueAt: vn('2026-01-20', '23:59') }),
        activity('a2', { dueAt: vn('2026-01-27', '23:59') }),
      ],
      members: [member(ME), member(PEER, { attempts: [peerAttempt] })],
    };
    const early = factsOf({ asOf: addDays(start, 2), section });
    expect(early.lms.activities.find((a) => a.activity.activityId === 'q1')?.due).toBe(false);
    const later = factsOf({ asOf: addDays(start, 4), section });
    const q = later.lms.activities.find((a) => a.activity.activityId === 'q1');
    expect(q?.due).toBe(true);
    expect(q?.dueAt?.getTime()).toBe(addDays(start, 3).getTime());
  });

  it('gia hạn cá nhân chỉ có hiệu lực từ lúc cấp; hạn nhóm áp cho thành viên nhóm', () => {
    const a = activity('a1', {
      dueAt: vn('2026-01-20', '23:59'),
      groupOverrides: [{ groupId: 'G1', dueAt: vn('2026-01-25', '23:59'), setAt: null }],
    });
    const asOf = vn('2026-01-22', '12:00');
    const section = { activities: [a, activity('a2', { dueAt: vn('2026-01-10', '23:59') })] };
    const due = (f: ReturnType<typeof factsOf>) =>
      f.lms.activities.find((x) => x.activity.activityId === 'a1')?.due;
    expect(due(factsOf({ asOf, section }))).toBe(true);
    expect(due(factsOf({ asOf, section, me: { groupIds: ['G1'] } }))).toBe(false);
    const override = {
      activityId: 'a1',
      dueAt: vn('2026-01-30', '23:59'),
      setAt: vn('2026-01-23'),
    };
    expect(due(factsOf({ asOf, section, me: { personalOverrides: [override] } }))).toBe(true);
    expect(
      due(factsOf({ asOf: vn('2026-01-24'), section, me: { personalOverrides: [override] } })),
    ).toBe(false);
  });

  it('bài dành riêng cho nhóm khác không tính cho em; em vào khóa muộn không tính bài hạn trước đó', () => {
    const acts = [
      activity('a1', { dueAt: vn('2026-01-10', '23:59') }),
      activity('g2', { dueAt: vn('2026-01-17', '23:59'), restricted: true, groupIds: ['G2'] }),
      activity('a3', { dueAt: vn('2026-01-24', '23:59') }),
      activity('a4', { dueAt: vn('2026-01-31', '23:59') }),
    ];
    const f = factsOf({
      asOf: ASOF,
      section: { activities: acts },
      me: { groupIds: ['G1'], enrolledAt: vn('2026-01-15') },
    });
    expect(f.lms.activities.map((a) => a.activity.activityId)).toEqual(['a3', 'a4']);
  });
});
