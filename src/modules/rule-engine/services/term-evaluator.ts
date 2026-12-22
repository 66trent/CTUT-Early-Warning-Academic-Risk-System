import { type EntityManager } from 'typeorm';
import { type EvaluationDataWarning, EvaluationRun } from '@/db/entities/evaluation-run.entity';
import { type RuleVersion } from '@/db/entities/rule-version.entity';
import { type Term } from '@/db/entities/term.entity';
import { EvaluationRunStatus } from '@/db/enums';
import { RISK_SCORE_RULE_CODE, type RiskScoreConfig } from '../evaluator/config';
import { evaluateStudent, type StudentEvaluation } from '../evaluator/engine';
import { sectionQuality } from '../evaluator/quality';
import { buildSectionFacts } from '../evaluator/section';
import { type SectionFacts } from '../evaluator/types';
import { loadSectionInputs, loadStudentInputs, sectionKeyOf } from './evaluation-loader';
import { type ActiveRuleSet, loadActiveRuleSet, parseCondition } from './rule-config.service';

/**
 * Bộ đánh giá của 1 học kỳ tại 1 mốc (docs/rules/08). Lần chạy thật, chạy thử và lệnh chạy lại theo
 * tuần dùng chung, nên cùng dữ liệu + cùng mốc luôn ra cùng kết quả.
 */
export interface TermEvaluator {
  /** Phiên bản RISK-SCORE đã dùng (ghi vào `RiskScoreLog.ruleVersionId`). */
  configVersionId: string;
  /** Cảnh báo chất lượng dữ liệu cấp lớp học phần. */
  sectionWarnings: EvaluationDataWarning[];
  /** Đánh giá 1 lô sinh viên (nạp dữ liệu của lô rồi chạy evaluator thuần). */
  evaluate(studentIds: string[]): Promise<StudentEvaluation[]>;
}

const WEEK_MS = 7 * 24 * 3600 * 1000;

/**
 * Mốc dữ liệu của học kỳ chạy lại: hết tuần đang chạy lại (cùng công thức lệnh chạy lại —
 * `data-import/replay/weeks.ts`). NULL khi không phải học kỳ chạy lại hoặc chưa chạy tuần nào.
 */
export function replayAsOf(term: Pick<Term, 'isReplay' | 'replayWeek' | 'startDate'>): Date | null {
  if (!term.isReplay || !term.replayWeek) return null;
  return new Date(term.startDate.getTime() + term.replayWeek * WEEK_MS - 1000);
}

/**
 * Mốc dữ liệu để HIỂN THỊ số liệu 1 học kỳ: mốc của lần đánh giá cả học kỳ hoàn tất gần nhất — số
 * trên hồ sơ khớp lý do cảnh báo. NULL khi học kỳ chưa đánh giá lần nào.
 */
export async function latestEvaluatedAsOf(em: EntityManager, term: Term): Promise<Date | null> {
  if (term.isReplay) return replayAsOf(term);
  const run = await em
    .createQueryBuilder(EvaluationRun, 'r')
    .select('MAX(r.asOf)', 'asOf')
    .where('r.termId = :termId AND r.courseId IS NULL AND r.status = :status', {
      termId: term.termId,
      status: EvaluationRunStatus.COMPLETED,
    })
    .getRawOne<{ asOf: Date | null }>();
  return run?.asOf ? new Date(run.asOf) : null;
}

export interface TermEvaluatorOptions {
  term: Term;
  asOf: Date;
  courseId: string | null;
  /** Chạy thử: thay phiên bản ACTIVE của luật (hoặc RISK-SCORE) bằng phiên bản nháp này. */
  draft?: RuleVersion;
}

/** Thay phiên bản nháp vào bộ luật đang áp dụng (chạy thử — docs/rules/11). */
function withDraft(loaded: ActiveRuleSet, draft?: RuleVersion): ActiveRuleSet {
  if (!draft) return loaded;
  const condition = parseCondition(draft.ruleCode, draft.condition);
  if (draft.ruleCode === RISK_SCORE_RULE_CODE) {
    return { ...loaded, config: condition as RiskScoreConfig };
  }
  const activeRules = new Map(loaded.activeRules);
  activeRules.set(draft.ruleCode, { ruleVersionId: draft.id, condition });
  return { ...loaded, activeRules };
}

export async function prepareTermEvaluator(
  em: EntityManager,
  opts: TermEvaluatorOptions,
): Promise<TermEvaluator> {
  const ruleSet = withDraft(await loadActiveRuleSet(em), opts.draft);
  // Dữ kiện lớp học phần tính 1 lần / lần chạy, dùng chung cho mọi em của lớp.
  const inputs = await loadSectionInputs(em, opts.term, opts.courseId ? [opts.courseId] : null);
  const sections = new Map<string, SectionFacts>();
  const sectionWarnings: EvaluationDataWarning[] = [];
  for (const input of inputs) {
    const facts = buildSectionFacts(input, opts.asOf, ruleSet.config);
    sections.set(sectionKeyOf(input.courseId, input.sectionCode), facts);
    sectionWarnings.push(...sectionQuality(facts, ruleSet.config));
  }
  const context = { ...ruleSet, asOf: opts.asOf, courseId: opts.courseId };
  return {
    configVersionId: ruleSet.configVersionId,
    sectionWarnings,
    evaluate: async (ids) => {
      const students = await loadStudentInputs(em, opts.term.termId, ids, sections);
      return students.map((input) => evaluateStudent(input, context));
    },
  };
}
