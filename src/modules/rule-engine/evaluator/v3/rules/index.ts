import { type RuleV3 } from '../types';
import { att01V3 } from './att-01';
import { att03 } from './att-03';
import { att04 } from './att-04';
import { att05 } from './att-05';
import { comb01V3 } from './comb-01';
import { eng01 } from './eng-01';
import { eng02 } from './eng-02';
import { eng03 } from './eng-03';
import { lms02V3 } from './lms-02';
import { lms04V3 } from './lms-04';
import { lms05 } from './lms-05';
import { lms06 } from './lms-06';
import { lms07 } from './lms-07';
import { lms08 } from './lms-08';

/**
 * Registry DUY NHẤT của bộ luật 3 — 14 luật (docs/rules/08 bản 3). Engine chỉ duyệt danh sách này;
 * thêm luật = thêm 1 file + 1 dòng (docs/rules/01). Thứ tự = `priority`; COMB-01 chạy sau cùng.
 */
export const RULES_V3: readonly RuleV3<unknown>[] = [
  att01V3,
  att03,
  att04,
  att05,
  lms02V3,
  lms04V3,
  lms05,
  lms06,
  lms07,
  lms08,
  eng01,
  eng02,
  eng03,
  comb01V3,
] as readonly RuleV3<unknown>[];

export function getRuleDefinitionV3(ruleCode: string): RuleV3<unknown> | undefined {
  return RULES_V3.find((r) => r.meta.ruleCode === ruleCode);
}
