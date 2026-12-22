import { type EntityManager } from 'typeorm';
import { type EvaluationDataWarning } from '@/db/entities/evaluation-run.entity';
import { type RuleVersion } from '@/db/entities/rule-version.entity';
import { type Term } from '@/db/entities/term.entity';
import { RISK_SCORE_RULE_CODE, type RiskScoreConfig } from '../evaluator/config';
import { evaluateStudent, type StudentEvaluation } from '../evaluator/engine';
import { type RuleSet, ruleSetForTerm } from '../evaluator/rule-sets';
import { type ActiveRule } from '../evaluator/types';
import { type RiskScoreConfigV3 } from '../evaluator/v3/config';
import { evaluateStudentV3 } from '../evaluator/v3/engine';
import { sectionQuality } from '../evaluator/v3/quality';
import { buildSectionFacts } from '../evaluator/v3/section';
import { type SectionFacts } from '../evaluator/v3/types';
import { findPreviousTerm, loadLmsContexts, loadStudentInputs } from './evaluation-loader';
import { loadSectionInputs, loadStudentInputsV3, sectionKeyOf } from './evaluation-loader-v3';
import { loadActiveRuleSet, loadActiveRuleSetV3, parseCondition } from './rule-config.service';

/**
 * Bộ đánh giá của 1 học kỳ tại 1 mốc — che 2 bộ luật sau 1 giao diện (docs/rules/08, chạy song
 * song tới Phase 18): học kỳ chạy lại (`Term.isReplay`) dùng bộ 3, học kỳ thường dùng bộ 2. Lần
 * chạy thật và chạy thử dùng chung, nên kết quả chạy thử khớp lần chạy thật.
 */
export interface TermEvaluator {
  ruleSet: RuleSet;
  /** Phiên bản RISK-SCORE đã dùng (ghi vào `RiskScoreLog.ruleVersionId`). */
  configVersionId: string;
  /** Cảnh báo chất lượng dữ liệu cấp lớp học phần (bộ 3; bộ 2 báo theo sinh viên). */
  sectionWarnings: EvaluationDataWarning[];
  /** Đánh giá 1 lô sinh viên (nạp dữ liệu của lô rồi chạy evaluator thuần). */
  evaluate(studentIds: string[]): Promise<StudentEvaluation[]>;
}

const WEEK_MS = 7 * 24 * 3600 * 1000;

/**
 * Mốc dữ liệu của học kỳ chạy lại: hết tuần đang chạy lại (cùng công thức lệnh chạy lại —
 * `data-import/replay/weeks.ts`). NULL khi không phải học kỳ chạy lại hoặc chưa chạy tuần nào.
 * Giao diện và chạy thử dùng mốc này để không "biết trước" dữ liệu tuần sau.
 */
export function replayAsOf(term: Pick<Term, 'isReplay' | 'replayWeek' | 'startDate'>): Date | null {
  if (!term.isReplay || !term.replayWeek) return null;
  return new Date(term.startDate.getTime() + term.replayWeek * WEEK_MS - 1000);
}

export interface TermEvaluatorOptions {
  term: Term;
  asOf: Date;
  courseId: string | null;
  termClosing?: boolean;
  /** Chạy thử: thay phiên bản ACTIVE của luật (hoặc RISK-SCORE) bằng phiên bản nháp này. */
  draft?: RuleVersion;
}

interface Loaded<C> {
  activeRules: Map<string, ActiveRule>;
  config: C;
  configVersionId: string;
}

/** Thay phiên bản nháp vào bộ luật đang áp dụng (chạy thử — docs/rules/11). */
function withDraft<C>(loaded: Loaded<C>, set: RuleSet, draft?: RuleVersion): Loaded<C> {
  if (!draft) return loaded;
  const condition = parseCondition(draft.ruleCode, draft.condition, set);
  if (draft.ruleCode === RISK_SCORE_RULE_CODE) return { ...loaded, config: condition as C };
  const activeRules = new Map(loaded.activeRules);
  activeRules.set(draft.ruleCode, { ruleVersionId: draft.id, condition });
  return { ...loaded, activeRules };
}

async function prepareV2(em: EntityManager, opts: TermEvaluatorOptions): Promise<TermEvaluator> {
  const ruleSet = withDraft<RiskScoreConfig>(await loadActiveRuleSet(em), 'V2', opts.draft);
  const previousTerm = await findPreviousTerm(em, opts.term);
  const lms = await loadLmsContexts(em, opts.term.termId, opts.asOf, ruleSet.config.lms);
  const context = {
    ...ruleSet,
    asOf: opts.asOf,
    courseId: opts.courseId,
    termClosing: opts.termClosing ?? false,
  };
  return {
    ruleSet: 'V2',
    configVersionId: ruleSet.configVersionId,
    sectionWarnings: [],
    evaluate: async (ids) => {
      const inputs = await loadStudentInputs(
        em,
        { term: opts.term, previousTerm },
        ids,
        opts.asOf,
        lms,
      );
      return inputs.map((input) => evaluateStudent(input, context));
    },
  };
}

async function prepareV3(em: EntityManager, opts: TermEvaluatorOptions): Promise<TermEvaluator> {
  const ruleSet = withDraft<RiskScoreConfigV3>(await loadActiveRuleSetV3(em), 'V3', opts.draft);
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
    ruleSet: 'V3',
    configVersionId: ruleSet.configVersionId,
    sectionWarnings,
    evaluate: async (ids) => {
      const students = await loadStudentInputsV3(em, opts.term.termId, ids, sections);
      return students.map((input) => evaluateStudentV3(input, context));
    },
  };
}

export function prepareTermEvaluator(
  em: EntityManager,
  opts: TermEvaluatorOptions,
): Promise<TermEvaluator> {
  return ruleSetForTerm(opts.term) === 'V3' ? prepareV3(em, opts) : prepareV2(em, opts);
}
