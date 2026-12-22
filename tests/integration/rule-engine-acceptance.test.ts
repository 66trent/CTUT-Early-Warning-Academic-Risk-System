import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type DataSource } from 'typeorm';
import { closeDataSource, getDataSource } from '@/db/data-source';
import { EvaluationRun } from '@/db/entities/evaluation-run.entity';
import { RiskScoreLog } from '@/db/entities/risk-score-log.entity';
import { RuleTrigger } from '@/db/entities/rule-trigger.entity';
import { RuleVersion } from '@/db/entities/rule-version.entity';
import { Student } from '@/db/entities/student.entity';
import { Term } from '@/db/entities/term.entity';
import {
  EvaluationRunStatus,
  EvaluationTrigger,
  OfficialAcademicStatus,
  RuleStatus,
  Severity,
} from '@/db/enums';
import { att01 } from '@/modules/rule-engine/evaluator/rules/att-01';
import { dryRunRuleVersion } from '@/modules/rule-engine/services/dry-run.service';
import { firstPage } from '@/lib/list-params';
import {
  getEvaluationFormOptions,
  getEvaluationRunDetail,
  listRunFilterOptions,
  listRunStudents,
  listEvaluationRuns,
} from '@/modules/rule-engine/services/evaluation-query.service';
import {
  failEvaluationRun,
  processEvaluationRun,
  requestAutoEvaluation,
  requestEvaluation,
} from '@/modules/rule-engine/services/evaluation-run.service';
import {
  activateRuleVersion,
  createRuleVersion,
  loadActiveRuleSet,
  seedRules,
} from '@/modules/rule-engine/services/rule-config.service';
import {
  cleanupDemo,
  DEMO,
  endOf,
  evaluate,
  EXPECTED_1010,
  filesOf,
  LOG,
  NNLT,
  SECTIONS,
  setupDemo,
  sv,
  vn,
} from '../helpers/demo-setup';
import {
  confirmGuessedMarks,
  IMPORT_ACTOR,
  loadDataset,
  noEnqueue,
  stageDataset,
  useMemoryStorage,
} from '../helpers/import-helpers';

/**
 * Đánh giá trên học kỳ thử 3 học phần × 20 sinh viên (tests/helpers/demo-setup.ts, kết quả tính tay):
 * so khớp ĐÚNG và ĐỦ dấu hiệu, chống rò rỉ thời gian, chặn trùng, phiên bản luật, chốt học kỳ.
 * Nghiệm thu trọn học kỳ HK2_2025 (5 học phần, 326 sinh viên): `hk2-2025-acceptance.test.ts`.
 */
let ds: DataSource;
const HK1 = DEMO.hk1;
const CLOSED = 'TSTHK3_27';

const EXPECTED_RUN1 = EXPECTED_1010.map(
  ([n, scope, rule, severity]) => `${sv(n)}|${scope}|${rule}|${severity}`,
).sort();

async function triggerKeys(runId: string): Promise<string[]> {
  const triggers = await ds.getRepository(RuleTrigger).findBy({ evaluationRunId: runId });
  return triggers.map((t) => `${t.studentId}|${t.scopeId}|${t.ruleCode}|${t.severity}`).sort();
}

beforeAll(async () => {
  ds = await getDataSource();
  useMemoryStorage();
  await setupDemo(ds);
  await ds.getRepository(Term).insert({
    termId: CLOSED,
    termName: `Học kỳ thử ${CLOSED}`,
    academicYear: '2027-2028',
    startDate: vn('2028-06-01'),
    endDate: vn('2028-07-31', '23:59:59'),
    isCurrent: false,
    closedAt: new Date(),
  });
});

afterAll(async () => {
  await cleanupDemo(ds);
  await closeDataSource();
});

describe('Mốc 10/10 và 16/10', () => {
  let run1: string;

  it('chạy 1, asOf 2025-10-10 → đúng và đủ dấu hiệu tính tay', async () => {
    run1 = await evaluate(HK1, endOf('2025-10-10'));
    expect(await triggerKeys(run1)).toEqual(EXPECTED_RUN1);
  });

  it('lần chạy COMPLETED, đủ tiến độ, mỗi sinh viên 1 RiskScore', async () => {
    const run = await ds.getRepository(EvaluationRun).findOneByOrFail({ id: run1 });
    expect(run).toMatchObject({
      status: EvaluationRunStatus.COMPLETED,
      totalStudents: 20,
      processedStudents: 20,
    });
    expect(await ds.getRepository(RiskScoreLog).countBy({ evaluationRunId: run1 })).toBe(20);
  });

  it('lý do dễ hiểu cho Cố vấn học tập', async () => {
    const triggers = await ds.getRepository(RuleTrigger).findBy({ evaluationRunId: run1 });
    const reason = (n: number, rule: string) =>
      triggers.find((t) => t.studentId === sv(n) && t.ruleCode === rule)?.reason ?? '';
    expect(reason(903, 'ATT-01')).toContain('Vắng 4/15 buổi');
    expect(reason(903, 'ATT-01')).toContain('vượt ngưỡng cấm thi');
    expect(reason(902, 'ATT-01')).toContain('còn được vắng 1 buổi');
    expect(reason(905, 'LMS-05')).toContain('3/4');
    expect(reason(914, 'ENG-01')).toContain('2 buổi');
  });

  it('chạy lại cùng mốc → cùng kết quả, mỗi lần chạy giữ trigger riêng; retry tính lại đúng', async () => {
    expect(await triggerKeys(await evaluate(HK1, endOf('2025-10-10')))).toEqual(EXPECTED_RUN1);
    expect(await ds.getRepository(RuleTrigger).countBy({ evaluationRunId: run1 })).toBe(
      EXPECTED_RUN1.length,
    );
    await ds.getRepository(EvaluationRun).update(run1, { status: EvaluationRunStatus.RUNNING });
    await processEvaluationRun(run1, noEnqueue);
    expect(await triggerKeys(run1)).toEqual(EXPECTED_RUN1);
  });

  it('chống rò rỉ thời gian: nạp thêm buổi 9 (15–17/10, em 901 vắng) không đổi kết quả mốc 10/10', async () => {
    const later = {
      ...SECTIONS.log,
      taken: 10,
      students: { ...SECTIONS.log.students, [sv(901)]: { marks: 'PPPPPPPPAA' } },
    };
    await loadDataset(ds, HK1, filesOf(later));
    expect(await triggerKeys(await evaluate(HK1, endOf('2025-10-10')))).toEqual(EXPECTED_RUN1);
  });

  it('mốc 16/10: bài 5 đến hạn 14/10, em 912 bỏ 2/5 bài → thêm LMS-05', async () => {
    const run2 = await evaluate(HK1, endOf('2025-10-16'));
    const keys = await triggerKeys(run2);
    expect(keys).toContain(`${sv(912)}|${NNLT}|LMS-05|${Severity.MEDIUM}`);
    // 1 trong 2 buổi vừa nạp đã học: em 901 vắng 1/10.
    expect(keys).toContain(`${sv(901)}|${LOG}|ATT-01|${Severity.MEDIUM}`);
  });

  it('engine không ghi trạng thái học vụ chính thức của sinh viên', async () => {
    const students = await ds.getRepository(Student).findBy({ classId: 'TSTK2411' });
    expect(students).toHaveLength(20);
    expect(students.every((s) => s.officialAcademicStatus === OfficialAcademicStatus.ACTIVE)).toBe(
      true,
    );
  });
});

describe('Lần chạy đánh giá — chặn trùng, học kỳ đã chốt, tự động sau nạp', () => {
  it('đang có lần chạy chờ cùng phạm vi → bấm lần 2 bị từ chối', async () => {
    const input = {
      termId: HK1,
      courseId: null,
      trigger: EvaluationTrigger.MANUAL,
      asOf: endOf('2025-10-16'),
      actorId: IMPORT_ACTOR,
      importBatchId: null,
    };
    const first = await requestEvaluation(input, noEnqueue);
    await expect(requestEvaluation(input, noEnqueue)).rejects.toMatchObject({
      code: 'RUN_IN_PROGRESS',
    });
    // Tự động trong lúc đang chờ → gộp vào lần chờ, không tạo thêm.
    expect(await requestAutoEvaluation({ id: 'x', termId: HK1 }, noEnqueue)).toBeNull();
    await processEvaluationRun(first ?? '', noEnqueue);
  });

  it('học kỳ đã chốt → không tạo lần chạy', async () => {
    await expect(
      requestEvaluation(
        {
          termId: CLOSED,
          courseId: null,
          trigger: EvaluationTrigger.MANUAL,
          asOf: new Date(),
          actorId: IMPORT_ACTOR,
          importBatchId: null,
        },
        noEnqueue,
      ),
    ).rejects.toMatchObject({ code: 'TERM_CLOSED' });
  });

  it('nạp lô dữ liệu học tập xong → tự tạo EvaluationRun AUTO_AFTER_IMPORT gắn lô', async () => {
    const staged = await stageDataset(ds, HK1, filesOf({ ...SECTIONS.nnlt, taken: 9 }));
    await confirmGuessedMarks(staged);
    const { confirmImportBatch } =
      await import('@/modules/data-import/services/import-batch.service');
    const { loadImportBatch } =
      await import('@/modules/data-import/services/import-processor.service');
    await confirmImportBatch(staged.id, IMPORT_ACTOR, noEnqueue);
    await loadImportBatch(staged.id, {
      retried: false,
      afterReconciled: (batch) => requestAutoEvaluation(batch, noEnqueue),
    });
    const run = await ds.getRepository(EvaluationRun).findOneByOrFail({ importBatchId: staged.id });
    expect(run).toMatchObject({
      trigger: EvaluationTrigger.AUTO_AFTER_IMPORT,
      status: EvaluationRunStatus.QUEUED,
      triggeredBy: null,
      termId: HK1,
    });
    await processEvaluationRun(run.id, noEnqueue);
  });

  it('job lỗi hết số lần thử → lần chạy FAILED kèm lý do', async () => {
    const runId = await requestEvaluation(
      {
        termId: HK1,
        courseId: null,
        trigger: EvaluationTrigger.MANUAL,
        asOf: endOf('2025-10-16'),
        actorId: IMPORT_ACTOR,
        importBatchId: null,
      },
      noEnqueue,
    );
    await failEvaluationRun(runId ?? '', 'test');
    expect(
      await ds.getRepository(EvaluationRun).findOneByOrFail({ id: runId ?? '' }),
    ).toMatchObject({ status: EvaluationRunStatus.FAILED });
  });
});

describe('Cấu hình luật — phiên bản mới, chạy thử chỉ đọc, chặn kích hoạt khi chưa chạy thử', () => {
  it('hạ mức đầu của ATT-01 xuống 3%: tạo phiên bản DRAFT, chưa chạy thử thì không kích hoạt được', async () => {
    // Chạy trong transaction rồi hủy — không để lại phiên bản thử trong DB.
    const [first, ...rest] = att01.defaultCondition.bands;
    await ds
      .transaction(async (em) => {
        const draft = await createRuleVersion(
          em,
          'ATT-01',
          { ...att01.defaultCondition, bands: [{ ...first, percent: 3 }, ...rest] },
          IMPORT_ACTOR,
        );
        expect(draft).toMatchObject({ status: RuleStatus.DRAFT, lastDryRunAt: null });
        await expect(activateRuleVersion(em, draft.id, IMPORT_ACTOR)).rejects.toMatchObject({
          code: 'DRY_RUN_REQUIRED',
        });
        const triggersBefore = await em.count(RuleTrigger);
        const dry = await dryRunRuleVersion(em, draft.id, HK1, IMPORT_ACTOR, endOf('2025-10-10'));
        // Hiện tại 6 sinh viên (902, 903, 904, 910, 911, 913); ngưỡng 3% thêm 907, 920 (vắng 1/15).
        expect(dry.current.students).toBe(6);
        expect(dry.proposed.students).toBe(8);
        expect(await em.count(RuleTrigger)).toBe(triggersBefore); // chỉ đọc
        await activateRuleVersion(em, draft.id, IMPORT_ACTOR);
        const active = await em.findBy(RuleVersion, {
          ruleCode: 'ATT-01',
          status: RuleStatus.ACTIVE,
        });
        expect(active.map((v) => v.id)).toEqual([draft.id]);
        throw new Error('ROLLBACK');
      })
      .catch((error: unknown) => {
        if (!(error instanceof Error) || error.message !== 'ROLLBACK') throw error;
      });
    const active = await ds
      .getRepository(RuleVersion)
      .findBy({ ruleCode: 'ATT-01', status: RuleStatus.ACTIVE });
    expect(active).toHaveLength(1);
  });

  it('cấu hình sai cấu trúc → từ chối, không tạo phiên bản', async () => {
    await expect(
      ds.transaction((em) => createRuleVersion(em, 'ATT-01', { bands: [] }, IMPORT_ACTOR)),
    ).rejects.toMatchObject({ code: 'INVALID_CONDITION' });
  });

  it('seed lại không tạo trùng; bộ luật ACTIVE đủ 14 luật + RISK-SCORE', async () => {
    await ds.transaction(async (em) => {
      expect(await seedRules(em, IMPORT_ACTOR)).toBe(0);
      const set = await loadActiveRuleSet(em);
      expect([...set.activeRules.keys()].sort()).toHaveLength(14);
      expect(set.config.weights).toEqual({ attendance: 0.4, lms: 0.4, engagement: 0.2 });
    });
  });
});

describe('Giao diện Admin — dữ liệu trả ra là object thuần, đúng thứ tự', () => {
  it('kết quả lần chạy theo sinh viên: mức cao nhất trước, kèm dấu hiệu, RiskScore, mức dữ liệu', async () => {
    const runId = await evaluate(HK1, endOf('2025-10-10'));
    const detail = await getEvaluationRunDetail(runId);
    expect(detail).not.toBeNull();
    expect(Object.getPrototypeOf(detail)).toBe(Object.prototype);
    expect(detail?.bySeverity.map((s) => s.severity)).toEqual([
      'CRITICAL',
      'HIGH',
      'MEDIUM',
      'LOW',
    ]);
    expect(detail?.triggerCount).toBe(detail?.bySeverity.reduce((sum, s) => sum + s.count, 0));

    const withSignals = await listRunStudents(runId, { all: false }, firstPage({ size: 100 }));
    expect(withSignals.total).toBe(detail?.studentsWithSignals);
    const first = withSignals.items[0];
    expect(Object.getPrototypeOf(first)).toBe(Object.prototype);
    expect(first?.maxSeverity).toBe('CRITICAL');
    expect(withSignals.items.every((r) => r.signalCount > 0)).toBe(true);
    expect(withSignals.items.reduce((sum, r) => sum + r.signals.length, 0)).toBe(
      detail?.triggerCount,
    );
    const s908 = withSignals.items.find((r) => r.studentId === sv(908));
    expect(s908).toMatchObject({ classId: 'TSTK2411' });
    expect(s908?.signals.find((t) => t.ruleCode === 'LMS-05')).toMatchObject({
      ruleName: 'Bỏ bài',
    });

    const all = await listRunStudents(runId, { all: true }, firstPage({ size: 100 }));
    expect(all.total).toBe(20);
    expect(all.items.every((r) => r.level !== undefined)).toBe(true);
    const lms05 = await listRunStudents(runId, { all: false, ruleCode: 'LMS-05' });
    expect(lms05.items.map((r) => r.studentId)).toContain(sv(908));
    const page2 = await listRunStudents(runId, { all: true }, firstPage({ size: 20, page: 2 }));
    expect(page2).toMatchObject({ items: [], total: 20 });
    const options = await listRunFilterOptions(runId);
    expect(options.classes).toEqual(['TSTK2411']);
    expect(options.rules.map((r) => r.ruleCode)).toContain('LMS-05');
    expect(await getEvaluationRunDetail('00000000-0000-0000-0000-000000000000')).toBeNull();
  });

  it('danh sách lần chạy + lựa chọn form (học kỳ đã chốt bị ẩn)', async () => {
    const { items, total } = await listEvaluationRuns();
    expect(total).toBeGreaterThan(0);
    expect(Object.getPrototypeOf(items[0])).toBe(Object.prototype);
    expect(items.some((r) => r.termId === HK1 && r.triggerCount > 0)).toBe(true);
    const options = await getEvaluationFormOptions();
    expect(options.terms.map((t) => t.termId)).toContain(HK1);
    expect(options.terms.map((t) => t.termId)).not.toContain(CLOSED);
  });
});

describe('Chốt học kỳ (TERM_CLOSING)', () => {
  it('lần chạy cuối tính như mọi lần chạy rồi chốt; học kỳ đã chốt không chạy thêm', async () => {
    const runId = await evaluate(HK1, endOf('2025-12-28'), [], EvaluationTrigger.TERM_CLOSING);
    // Bài vẫn xét tới cuối kỳ; điểm danh bỏ sót quá 30% buổi nên không xét luật điểm danh.
    const rules = (await triggerKeys(runId)).filter((k) => k.includes(NNLT));
    expect(rules).toContain(`${sv(908)}|${NNLT}|LMS-05|${Severity.HIGH}`);
    expect(rules.some((k) => k.includes('ATT-'))).toBe(false);
    expect((await ds.getRepository(Term).findOneByOrFail({ termId: HK1 })).closedAt).not.toBeNull();
    await expect(
      requestEvaluation(
        {
          termId: HK1,
          courseId: null,
          trigger: EvaluationTrigger.MANUAL,
          asOf: endOf('2025-12-28'),
          actorId: IMPORT_ACTOR,
          importBatchId: null,
        },
        noEnqueue,
      ),
    ).rejects.toMatchObject({ code: 'TERM_CLOSED' });
  });
});
