import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type DataSource, In } from 'typeorm';
import { closeDataSource, getDataSource } from '@/db/data-source';
import { Alert } from '@/db/entities/alert.entity';
import { Enrollment } from '@/db/entities/enrollment.entity';
import { Student } from '@/db/entities/student.entity';
import { Term } from '@/db/entities/term.entity';
import { type Severity } from '@/db/enums';
import { maxSeverity } from '@/modules/rule-engine/evaluator/helpers';
import { endOf, evaluate } from '../helpers/demo-setup';
import {
  cleanupHk2,
  expectedTriggers,
  HK2_DIR,
  HK2_SECTIONS,
  setupHk2,
  storedTriggers,
  toTestCodes,
} from '../helpers/hk2-2025';
import { loadDataset, useMemoryStorage } from '../helpers/import-helpers';

/**
 * Nghiệm thu học kỳ HK2_2025 (docs/du-lieu/HK2_2025): 5 lớp học phần, 326 sinh viên, đi qua đường
 * nhập thật rồi đánh giá. So khớp ĐÚNG và ĐỦ mọi dấu hiệu với `ket-qua-mong-doi.json`, do
 * `tinh_ket_qua.py` tính độc lập từ đặc tả docs/rules/08 (không dùng mã nguồn của hệ thống).
 */
let ds: DataSource;
const TERM = 'TSTHK2_25';
/** Hết tuần → ngày Chủ nhật của tuần đó. */
const WEEKS = [
  [6, '2026-02-15'],
  [10, '2026-03-15'],
  [15, '2026-04-19'],
  [19, '2026-05-17'],
] as const;

const sectionFilesOf = (section: string) => {
  const dir = `${HK2_DIR}/bo-du-lieu/${section}`;
  return readdirSync(dir)
    .filter((n) => n.endsWith('.csv'))
    .map((n) => ({
      fileName: `tst-${toTestCodes(section)}${n.slice(section.length)}`,
      data: Buffer.from(toTestCodes(readFileSync(`${dir}/${n}`, 'utf8')), 'utf8'),
    }));
};

beforeAll(async () => {
  ds = await getDataSource();
  useMemoryStorage();
  await setupHk2(ds, { termId: TERM });
}, 60_000);

afterAll(async () => {
  await cleanupHk2(ds);
  await closeDataSource();
}, 60_000);

describe('HK2_2025: nhập đủ 5 lớp học phần rồi đánh giá', () => {
  it.each(HK2_SECTIONS)(
    'nhập bộ dữ liệu của lớp học phần %s, 0 dòng lỗi',
    async (section) => {
      const files = sectionFilesOf(section);
      expect(files).toHaveLength(14);
      await loadDataset(ds, TERM, files);
    },
    60_000,
  );

  it('335 lượt đăng ký của 324 sinh viên (2 em rút trước tuần cuối); hệ thống không đụng trạng thái học vụ', async () => {
    const enrollments = await ds.getRepository(Enrollment).findBy({ termId: TERM });
    expect(enrollments).toHaveLength(335);
    const ids = [...new Set(enrollments.map((e) => e.studentId))];
    expect(ids).toHaveLength(324);
    const before = await ds.getRepository(Student).findBy({ studentId: In(ids) });
    expect(new Set(before.map((s) => s.officialAcademicStatus)).size).toBe(1);
  });

  it.each(WEEKS)(
    'hết tuần %i (%s): đúng và đủ mọi dấu hiệu',
    async (week, date) => {
      const runId = await evaluate(TERM, endOf(date));
      const expected = expectedTriggers(week);
      expect(expected.length).toBeGreaterThan(100);
      expect(await storedTriggers(ds, runId)).toEqual(expected);
    },
    60_000,
  );

  it('mỗi sinh viên có dấu hiệu = đúng 1 cảnh báo, mức = mức cao nhất; mọi cảnh báo chỉ tham khảo', async () => {
    const top = new Map<string, Severity>();
    for (const line of expectedTriggers(19)) {
      const [student = '', , , severity] = line.split('|');
      const s = severity as Severity;
      top.set(student, top.has(student) ? maxSeverity([top.get(student)!, s])! : s);
    }
    const alerts = await ds.getRepository(Alert).findBy({ termId: TERM });
    const current = new Map(alerts.map((a) => [a.studentId, a]));
    expect(alerts).toHaveLength(current.size);
    expect(alerts.every((a) => a.isReferenceOnly)).toBe(true);
    for (const [student, severity] of top) {
      expect([student, current.get(student)?.severity]).toEqual([student, severity]);
    }
    expect((await ds.getRepository(Term).findOneByOrFail({ termId: TERM })).closedAt).toBeNull();
  });
});
