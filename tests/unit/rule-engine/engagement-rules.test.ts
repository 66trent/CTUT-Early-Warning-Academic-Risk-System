import { describe, expect, it } from 'vitest';
import { DataStatus, Severity } from '@/db/enums';
import { comb01 } from '@/modules/rule-engine/evaluator/rules/comb-01';
import {
  addDays,
  afterSession,
  CONFIG,
  classDays,
  evaluateRules,
  factsOf,
  hitOf,
  learningDay,
  resource,
  sessionStart,
  TERM_START,
  vn,
  weeklySessions,
} from '../../helpers/evaluator-fixtures';

const ENG = ['ENG-01', 'ENG-02', 'ENG-03'];
/** Lớp có tài liệu (nhóm truy cập áp dụng) và cả lớp học mỗi ngày tới hết tháng 3. */
const ACTIVE_CLASS = {
  resources: [resource('r0', TERM_START)],
  classLearning: classDays('2026-01-05', '2026-03-31'),
};

describe('ENG-01: không có hoạt động học (theo buổi)', () => {
  it('K = 2 buổi kể từ lần học gần nhất → Trung bình', () => {
    const ev = evaluateRules(
      {
        asOf: afterSession(3),
        sessions: 6,
        myMarks: 'PPP',
        section: ACTIVE_CLASS,
        me: { daily: [learningDay('2026-01-07')] },
      },
      ENG,
    );
    const hit = hitOf(ev, 'ENG-01');
    expect(hit?.severity).toBe(Severity.MEDIUM);
    expect(hit?.reason).toBe('Chưa học gì trên Moodle từ ngày 07/01/2026 — đã qua 2 buổi.');
    expect(hit?.inputSnapshot).toMatchObject({
      inactiveSessions: 2,
      lastLearningDate: '2026-01-07',
    });
  });

  it('K = 1 → không báo', () => {
    const ev = evaluateRules(
      {
        asOf: afterSession(2),
        sessions: 6,
        myMarks: 'PP',
        section: ACTIVE_CLASS,
        me: { daily: [learningDay('2026-01-07')] },
      },
      ENG,
    );
    expect(hitOf(ev, 'ENG-01')).toBeNull();
  });

  it('chưa từng học → đếm từ lúc vào khóa, K = 3 → Cao', () => {
    const ev = evaluateRules(
      {
        asOf: afterSession(4),
        sessions: 6,
        myMarks: 'PPPP',
        section: ACTIVE_CLASS,
        me: { enrolledAt: vn('2026-01-10') },
      },
      ENG,
    );
    expect(hitOf(ev, 'ENG-01')?.severity).toBe(Severity.HIGH);
    expect(hitOf(ev, 'ENG-01')?.reason).toContain('từ khi vào khóa (10/01/2026)');
  });

  it('buổi cả lớp không ai học tới buổi kế tiếp không tính (hết nội dung, tuần thi)', () => {
    const quiet = { ...ACTIVE_CLASS, classLearning: classDays('2026-01-05', '2026-01-14') };
    const ev = evaluateRules(
      {
        asOf: afterSession(4),
        sessions: 6,
        myMarks: 'PPPP',
        section: quiet,
        me: { daily: [learningDay('2026-01-07')] },
      },
      ENG,
    );
    expect(hitOf(ev, 'ENG-01')).toBeNull();
    expect(
      factsOf({ asOf: afterSession(4), sessions: 6, myMarks: 'PPPP', section: quiet }).engagement
        .activeSessions,
    ).toHaveLength(2);
  });

  it('không có lịch buổi → không chạy nhóm ENG', () => {
    const ev = evaluateRules({ asOf: afterSession(4), section: ACTIVE_CLASS }, ENG);
    expect(ev.triggers).toEqual([]);
  });

  it('nhật ký khóa trễ quá 1 ngày → truy cập STALE, giữ dấu hiệu cũ', () => {
    const stale = {
      ...ACTIVE_CLASS,
      coverage: { logUntil: vn('2026-01-20'), plannedActivityCount: null },
    };
    const ev = evaluateRules(
      { asOf: afterSession(4), sessions: 6, myMarks: 'PPPP', section: stale },
      ENG,
    );
    expect(ev.triggers).toEqual([]);
    expect(ev.staleEngagementScopes).toEqual(['TSTV3']);
  });
});

describe('ENG-02: hoạt động học giảm mạnh (chỉ tuần có buổi)', () => {
  /** 4 tuần có buổi; em học `days[i]` ngày ở tuần i+1 (thứ Ba → …). */
  const scenario = (days: number[], sessions = days.length, extra: object = {}) => {
    const daily = days.flatMap((n, w) =>
      Array.from({ length: n }, (_, d) => learningDay(dateOf(addDays(sessionStart(w + 1), d)))),
    );
    return evaluateRules(
      {
        asOf: addDays(TERM_START, 7 * days.length),
        sessions,
        myMarks: 'P'.repeat(sessions),
        section: { ...ACTIVE_CLASS, ...extra },
        me: { daily },
      },
      ['ENG-02'],
    );
  };

  it('r × n = b → không báo (cần giảm hẳn)', () => {
    expect(hitOf(scenario([2, 2, 2, 2]), 'ENG-02')).toBeNull();
    expect(hitOf(scenario([2, 2, 1, 1]), 'ENG-02')).toBeNull();
  });

  it('nền 2 ngày/tuần, 2 tuần gần đây 1 ngày tổng → Trung bình', () => {
    const hit = hitOf(scenario([2, 2, 1, 0]), 'ENG-02');
    expect(hit?.severity).toBe(Severity.MEDIUM);
    expect(hit?.inputSnapshot).toMatchObject({ recentDays: 1, baselineDays: 4, baselineWeeks: 2 });
  });

  it('nền b = n − 1 (dưới 1 ngày/tuần) → không xét', () => {
    expect(hitOf(scenario([1, 0, 0, 0]), 'ENG-02')).toBeNull();
  });

  it('chỉ 3 tuần có buổi → không xét', () => {
    expect(hitOf(scenario([3, 3, 0]), 'ENG-02')).toBeNull();
  });

  it('tuần cả lớp không ai học không vào phép so', () => {
    const quiet = { classLearning: classDays('2026-01-05', '2026-01-18') };
    expect(hitOf(scenario([2, 2, 0, 0], 4, quiet), 'ENG-02')).toBeNull();
  });
});

describe('ENG-03: không xem tài liệu', () => {
  const docs = Array.from({ length: 10 }, (_, i) => resource(`r${i}`, TERM_START));
  const viewed = (n: number) =>
    docs.slice(0, n).map((r) => ({ resourceId: r.resourceId, firstViewedAt: vn('2026-01-07') }));
  const run = (n: number, resources = docs) =>
    evaluateRules(
      {
        asOf: afterSession(2),
        sessions: 4,
        myMarks: 'PP',
        section: { ...ACTIVE_CLASS, resources },
        me: { views: viewed(n), daily: [learningDay('2026-01-13')] },
      },
      ENG,
    );

  it('10 tài liệu, mở 3 (đúng 30%) → không báo', () => {
    expect(hitOf(run(3), 'ENG-03')).toBeNull();
  });

  it('mở 2 → Thấp', () => {
    expect(hitOf(run(2), 'ENG-03')?.reason).toBe('Mới mở 2/10 tài liệu đã học tới.');
  });

  it('tài liệu đăng sau buổi gần nhất chưa tính; dưới 3 tài liệu → không xét', () => {
    const later = [...docs.slice(0, 2), resource('r-late', addDays(afterSession(2), -1))];
    expect(hitOf(run(0, later), 'ENG-03')).toBeNull();
  });

  it('không có lịch buổi → không chạy dù chưa mở tài liệu nào', () => {
    const ev = evaluateRules(
      {
        asOf: afterSession(2),
        section: { ...ACTIVE_CLASS, resources: docs },
        me: { daily: [learningDay('2026-01-13')] },
      },
      ENG,
    );
    expect(hitOf(ev, 'ENG-03')).toBeNull();
  });

  it('em vào khóa muộn: tài liệu đăng trước lúc ghi danh không tính', () => {
    const enrolledAt = vn('2026-01-08');
    const fresh = Array.from({ length: 3 }, (_, i) => resource(`n${i}`, vn('2026-01-09')));
    const scenario = (resources: typeof docs) =>
      evaluateRules(
        {
          asOf: afterSession(2),
          sessions: 4,
          myMarks: '.P',
          section: { ...ACTIVE_CLASS, resources },
          me: { enrolledAt, daily: [learningDay('2026-01-13')] },
        },
        ENG,
      );
    expect(hitOf(scenario(docs), 'ENG-03')).toBeNull();
    expect(hitOf(scenario([...docs, ...fresh]), 'ENG-03')?.reason).toBe(
      'Mới mở 0/3 tài liệu đã học tới.',
    );
  });
});

describe('COMB-01: nhiều nguồn cùng xấu', () => {
  const evaluate = (
    hits: {
      ruleCode: string;
      signal: 'ATTENDANCE' | 'LMS' | 'ENGAGEMENT' | null;
      severity: Severity;
    }[],
  ) =>
    comb01.evaluate(
      {
        facts: factsOf({ asOf: afterSession(1) }),
        asOf: afterSession(1),
        config: CONFIG,
        priorHits: hits,
        conditions: new Map(),
      },
      comb01.defaultCondition,
    ).hit;

  it('ATT-01 Trung bình + LMS-02 Trung bình → Cao', () => {
    const hit = evaluate([
      { ruleCode: 'ATT-01', signal: 'ATTENDANCE', severity: Severity.MEDIUM },
      { ruleCode: 'LMS-02', signal: 'LMS', severity: Severity.MEDIUM },
    ]);
    expect(hit?.severity).toBe(Severity.HIGH);
    expect(hit?.reason).toBe('Có dấu hiệu ở 2 nguồn: điểm danh (Trung bình), bài (Trung bình).');
  });

  it('ATT-01 + ATT-04 (cùng nguồn điểm danh) → không báo', () => {
    expect(
      evaluate([
        { ruleCode: 'ATT-01', signal: 'ATTENDANCE', severity: Severity.CRITICAL },
        { ruleCode: 'ATT-04', signal: 'ATTENDANCE', severity: Severity.HIGH },
      ]),
    ).toBeNull();
  });

  it('LMS-04 Thấp + ATT-01 → không báo (chỉ tính từ Trung bình)', () => {
    expect(
      evaluate([
        { ruleCode: 'ATT-01', signal: 'ATTENDANCE', severity: Severity.HIGH },
        { ruleCode: 'LMS-04', signal: null, severity: Severity.LOW },
      ]),
    ).toBeNull();
  });

  it('chạy sau các luật thường trong cùng lần đánh giá', () => {
    const sessions = weeklySessions(10);
    const ev = evaluateRules({
      asOf: afterSession(10),
      sessions,
      myMarks: 'PPPPPPPAAA',
      section: ACTIVE_CLASS,
      me: { daily: [learningDay('2026-01-07')] },
    });
    expect(hitOf(ev, 'COMB-01')?.reason).toContain('điểm danh');
    expect(hitOf(ev, 'COMB-01')?.reason).toContain('truy cập');
  });
});

describe('Nhóm truy cập: DataStatus', () => {
  it('không có nhật ký (chưa khai báo phủ) → MISSING; lớp không tài liệu, không bài → NOT_APPLICABLE', () => {
    expect(
      factsOf({ asOf: afterSession(2), sessions: 4, section: { coverage: null } }).engagement
        .status,
    ).toBe(DataStatus.MISSING);
    expect(factsOf({ asOf: afterSession(2), sessions: 4 }).engagement.status).toBe(
      DataStatus.NOT_APPLICABLE,
    );
  });
});

function dateOf(d: Date): string {
  return new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}
