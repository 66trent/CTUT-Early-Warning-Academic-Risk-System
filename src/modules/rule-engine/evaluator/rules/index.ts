import { type RuleDefinition } from '../types';
import { att01 } from './att-01';
import { att03 } from './att-03';
import { att04 } from './att-04';
import { att05 } from './att-05';
import { comb01 } from './comb-01';
import { eng01 } from './eng-01';
import { eng02 } from './eng-02';
import { eng03 } from './eng-03';
import { lms02 } from './lms-02';
import { lms04 } from './lms-04';
import { lms05 } from './lms-05';
import { lms06 } from './lms-06';
import { lms07 } from './lms-07';
import { lms08 } from './lms-08';

/**
 * Registry DUY NHẤT — 14 luật (docs/rules/08). Engine chỉ duyệt danh sách này;
 * thêm luật = thêm 1 file + 1 dòng (docs/rules/01). Thứ tự = `priority`; COMB-01 chạy sau cùng.
 */
export const RULES: readonly RuleDefinition<unknown>[] = [
  att01,
  att03,
  att04,
  att05,
  lms02,
  lms04,
  lms05,
  lms06,
  lms07,
  lms08,
  eng01,
  eng02,
  eng03,
  comb01,
] as readonly RuleDefinition<unknown>[];

export function getRuleDefinition(ruleCode: string): RuleDefinition<unknown> | undefined {
  return RULES.find((r) => r.meta.ruleCode === ruleCode);
}
