import { describe, expect, it } from 'vitest';
import { DataStatus, Severity } from '@/db/enums';
import {
  afterSession,
  evaluateRules,
  factsOf,
  hitOf,
  marks,
  ME,
  PEER,
  sessionStart,
  weeklySessions,
} from '../../helpers/evaluator-fixtures';

const ATT = ['ATT-01', 'ATT-03', 'ATT-04', 'ATT-05'];

describe('ATT-01: vắng gần ngưỡng cấm thi, đếm theo buổi', () => {
  it('T = 15: vắng 3 (đúng 20%) → Cao, nhắc không còn được vắng', () => {
    const ev = evaluateRules(
      { asOf: afterSession(15), sessions: 15, myMarks: 'AAA' + 'P'.repeat(12) },
      ATT,
    );
    const hit = hitOf(ev, 'ATT-01');
    expect(hit?.severity).toBe(Severity.HIGH);
    expect(hit?.reason).toBe('Vắng 3/15 buổi (20%) · không còn được vắng thêm buổi nào.');
    expect(hit?.inputSnapshot).toMatchObject({ total: 15, held: 15, absentSessions: 3 });
  });

  it('T = 15: vắng 4 → Rất cao (vượt ngưỡng cấm thi, chỉ tham khảo)', () => {
    const ev = evaluateRules(
      { asOf: afterSession(15), sessions: 15, myMarks: 'AAEA' + 'P'.repeat(11) },
      ATT,
    );
    expect(hitOf(ev, 'ATT-01')?.severity).toBe(Severity.CRITICAL);
    expect(hitOf(ev, 'ATT-01')?.reason).toContain(
      'đã vượt ngưỡng cấm thi theo quy chế (tham khảo)',
    );
  });

  it('mẫu số là cả học kỳ: mới học 5 buổi, vắng 2/15 → Trung bình, còn được vắng 1 buổi', () => {
    const ev = evaluateRules({ asOf: afterSession(5), sessions: 15, myMarks: 'PAPAP' }, ATT);
    expect(hitOf(ev, 'ATT-01')?.severity).toBe(Severity.MEDIUM);
    expect(hitOf(ev, 'ATT-01')?.reason).toContain('còn được vắng 1 buổi');
  });

  it('vắng 1/15 → không báo', () => {
    const ev = evaluateRules(
      { asOf: afterSession(15), sessions: 15, myMarks: 'A' + 'P'.repeat(14) },
      ATT,
    );
    expect(hitOf(ev, 'ATT-01')).toBeNull();
  });

  it('không tính vắng có phép khi cấu hình tắt', () => {
    const ev = evaluateRules(
      { asOf: afterSession(15), sessions: 15, myMarks: 'EEEE' + 'P'.repeat(11) },
      ['ATT-01'],
      {
        'ATT-01': {
          countExcused: false,
          bands: [{ percent: 10, op: 'gte', severity: Severity.MEDIUM }],
        },
      },
    );
    expect(hitOf(ev, 'ATT-01')).toBeNull();
  });

  it('điểm danh STALE (bỏ sót 4/10 buổi > 30%) → không chạy, giữ dấu hiệu cũ', () => {
    const ev = evaluateRules(
      { asOf: afterSession(10), sessions: 10, myMarks: 'AAAAAA', peerMarks: 'PPPPPP' },
      ATT,
    );
    expect(ev.triggers).toEqual([]);
    expect(ev.staleScopes).toEqual(['TSTV3']);
  });

  it('buổi nghi lỗi (không em nào có mặt) không vào H, V nhưng vẫn nằm trong T', () => {
    const f = factsOf({ asOf: afterSession(5), sessions: 5, myMarks: 'PPAPP', peerMarks: 'PPAPP' });
    expect(f.attendance).toMatchObject({ total: 5, suspect: 1 });
    expect(f.attendance.held).toHaveLength(4);
  });

  it('T = 15 có 1 buổi nghi lỗi: vắng 3 buổi khác vẫn là 3/15 → Cao, KHÔNG báo vượt ngưỡng cấm thi', () => {
    const peerMarks = 'P'.repeat(6) + 'A' + 'P'.repeat(8);
    const at = (myMarks: string) =>
      hitOf(
        evaluateRules({ asOf: afterSession(15), sessions: 15, myMarks, peerMarks }, ATT),
        'ATT-01',
      );
    const three = at('AAAPPPA' + 'P'.repeat(8));
    expect(three?.severity).toBe(Severity.HIGH);
    expect(three?.reason).toBe('Vắng 3/15 buổi (20%) · không còn được vắng thêm buổi nào.');
    expect(three?.inputSnapshot).toMatchObject({ total: 15, held: 14, suspectSessions: 1 });
    expect(at('AAAAPPA' + 'P'.repeat(8))?.severity).toBe(Severity.CRITICAL);
  });
});

describe('ATT-03: đi trễ nhiều', () => {
  it('3 buổi đi trễ → Thấp', () => {
    const ev = evaluateRules({ asOf: afterSession(6), sessions: 6, myMarks: 'LPLPLP' }, ATT);
    expect(hitOf(ev, 'ATT-03')?.severity).toBe(Severity.LOW);
    expect(hitOf(ev, 'ATT-03')?.inputSnapshot).toMatchObject({ lateSessions: 3, held: 6 });
  });

  it('2 buổi đi trễ → không báo', () => {
    const ev = evaluateRules({ asOf: afterSession(6), sessions: 6, myMarks: 'LPLPPP' }, ATT);
    expect(hitOf(ev, 'ATT-03')).toBeNull();
  });

  it('điểm danh MISSING (lớp chưa có buổi nào) → không chạy', () => {
    const ev = evaluateRules({ asOf: afterSession(6) }, ATT);
    expect(ev.triggers).toEqual([]);
    expect(factsOf({ asOf: afterSession(6) }).attendance.status).toBe(DataStatus.MISSING);
  });

  it('điểm danh STALE (bỏ sót 4/10 buổi) → không chạy dù đã đi trễ 4 buổi', () => {
    const ev = evaluateRules(
      { asOf: afterSession(10), sessions: 10, myMarks: 'LLLLPP', peerMarks: 'PPPPPP' },
      ATT,
    );
    expect(hitOf(ev, 'ATT-03')).toBeNull();
  });
});

describe('ATT-04: vắng liên tiếp', () => {
  it('A, (buổi bỏ sót), E → chuỗi 2 → Trung bình: buổi không có dấu không cộng, không ngắt', () => {
    const ev = evaluateRules(
      { asOf: afterSession(4), sessions: 4, myMarks: 'PA.E', peerMarks: 'PP.P' },
      ATT,
    );
    expect(hitOf(ev, 'ATT-04')?.severity).toBe(Severity.MEDIUM);
    expect(hitOf(ev, 'ATT-04')?.inputSnapshot).toMatchObject({
      absenceStreak: 2,
      latestSession: 'S04',
    });
  });

  it('buổi chờ điểm danh (chưa quá 48 giờ) không ngắt chuỗi', () => {
    const asOf = new Date(sessionStart(4).getTime() + 3600 * 1000);
    const ev = evaluateRules({ asOf, sessions: 4, myMarks: 'PAA.', peerMarks: 'PPP.' }, ATT);
    expect(hitOf(ev, 'ATT-04')?.inputSnapshot).toMatchObject({ absenceStreak: 2 });
  });

  it('3 buổi liên tiếp → Cao; P ở giữa ngắt chuỗi', () => {
    expect(
      hitOf(evaluateRules({ asOf: afterSession(4), sessions: 4, myMarks: 'PAAA' }, ATT), 'ATT-04')
        ?.severity,
    ).toBe(Severity.HIGH);
    expect(
      hitOf(evaluateRules({ asOf: afterSession(3), sessions: 3, myMarks: 'APA' }, ATT), 'ATT-04'),
    ).toBeNull();
  });

  it('chưa có buổi nào trong H → không chạy', () => {
    const ev = evaluateRules({ asOf: afterSession(2), sessions: 2, myMarks: '..' }, ATT);
    expect(hitOf(ev, 'ATT-04')).toBeNull();
  });
});

describe('ATT-05: nhịp vắng dự báo cấm thi', () => {
  it('H = 5, V = 2 → Cao (giữ nhịp, cuối kỳ khoảng 6/15)', () => {
    const ev = evaluateRules({ asOf: afterSession(5), sessions: 15, myMarks: 'PPPAA' }, ATT);
    const hit = hitOf(ev, 'ATT-05');
    expect(hit?.severity).toBe(Severity.HIGH);
    expect(hit?.inputSnapshot).toMatchObject({
      held: 5,
      absentSessions: 2,
      total: 15,
      projected: 6,
    });
  });

  it('H = 10, V = 2 (đúng 20%) → không báo', () => {
    const ev = evaluateRules({ asOf: afterSession(10), sessions: 15, myMarks: 'PPPPPPPPAA' }, ATT);
    expect(hitOf(ev, 'ATT-05')).toBeNull();
  });

  it('chỉ dự báo trên buổi còn lại: hết buổi thì không báo dù có buổi bỏ sót / nghi lỗi', () => {
    // 15 buổi: 1 nghi lỗi (cả lớp A), 1 bỏ sót → H = 13, V = 3: 3/13 > 20% nhưng 3/15 = 20%.
    const course = {
      sessions: 15,
      myMarks: 'AAAPPPA.PPPPPPP',
      peerMarks: 'PPPPPPA.PPPPPPP',
    };
    const at = (k: number) =>
      hitOf(evaluateRules({ asOf: afterSession(k), ...course }, ATT), 'ATT-05');
    // Còn 5 buổi (H = 8): 3 × (8 + 5) / 8 → khoảng 5/15 buổi.
    expect(at(10)?.inputSnapshot).toMatchObject({ held: 8, total: 15, projected: 5 });
    expect(at(15)).toBeNull();
  });

  it('H = 4 → chưa xét', () => {
    const ev = evaluateRules({ asOf: afterSession(4), sessions: 15, myMarks: 'PPAA' }, ATT);
    expect(hitOf(ev, 'ATT-05')).toBeNull();
  });

  it('đã vượt ngưỡng ở ATT-01 (V × 100 > 20 × T) → không xét, chỉ ATT-01', () => {
    const ev = evaluateRules({ asOf: afterSession(5), sessions: 15, myMarks: 'PAAAA' }, ATT);
    expect(hitOf(ev, 'ATT-05')).toBeNull();
    expect(hitOf(ev, 'ATT-01')?.severity).toBe(Severity.CRITICAL);
  });

  it('ngưỡng cấm thi và cách đếm vắng có phép lấy theo ATT-01 đang áp dụng', () => {
    const att01 = (percent: number, countExcused = true) => ({
      'ATT-01': {
        countExcused,
        bands: [
          { percent: 10, op: 'gte', severity: Severity.MEDIUM },
          { percent, op: 'gt', severity: Severity.CRITICAL },
        ],
      },
    });
    const run = (marksOfMe: string, conditions: Record<string, unknown>) =>
      hitOf(
        evaluateRules({ asOf: afterSession(5), sessions: 15, myMarks: marksOfMe }, ATT, conditions),
        'ATT-05',
      );
    // Ngưỡng 50%: vắng 2/5 = 40% chưa vượt nhịp → không báo (ngưỡng 20% thì báo).
    expect(run('PPPAA', att01(50))).toBeNull();
    expect(run('PPPAA', att01(20))?.inputSnapshot).toMatchObject({ limitPercent: 20 });
    // ATT-01 không tính vắng có phép → 2 buổi E không phải vắng.
    expect(run('PPPEE', att01(20, false))).toBeNull();
    expect(run('PPPEE', att01(20, true))?.severity).toBe(Severity.HIGH);
  });
});

describe('Điểm danh: trạng thái buổi và dữ liệu không hợp lệ', () => {
  it('2 dấu cho 1 buổi → điểm danh của em INVALID', () => {
    const sessions = weeklySessions(3);
    const f = factsOf({
      asOf: afterSession(3),
      sessions,
      myMarks: 'PPP',
      section: {
        marks: [
          ...marks(ME, sessions, 'PPP'),
          ...marks(ME, sessions, 'A'),
          ...marks(PEER, sessions, 'PPP'),
        ],
      },
    });
    expect(f.attendance.status).toBe(DataStatus.INVALID);
  });
});
