import { z } from 'zod';
import { RuleGroup, Severity } from '@/db/enums';
import { formatVnDate, vnDateKey } from '../helpers';
import { bandsMaxSeverity, countBandsSchema, inactiveSessions, matchCountBands } from '../measures';
import { type RuleDefinition } from '../types';

const conditionSchema = z.object({ bands: countBandsSchema });
export type Eng01Condition = z.infer<typeof conditionSchema>;

/**
 * ENG-01 — Không có hoạt động học (docs/rules/08): tính theo BUỔI học — `K` = số buổi của em
 * (đã học, không nghi lỗi) bắt đầu sau lần có hoạt động học gần nhất. Cần lịch buổi.
 */
export const eng01: RuleDefinition<Eng01Condition> = {
  stage: 'BASE',
  meta: {
    ruleCode: 'ENG-01',
    ruleName: 'Không có hoạt động học',
    ruleGroup: RuleGroup.ENGAGEMENT,
    scope: 'PER_COURSE',
    priority: 31,
    signal: 'ENGAGEMENT',
    requires: 'ENGAGEMENT',
  },
  conditionSchema,
  defaultCondition: {
    bands: [
      { min: 2, severity: Severity.MEDIUM },
      { min: 3, severity: Severity.HIGH },
    ],
  },
  maxSeverity: (c) => bandsMaxSeverity(c.bands) ?? Severity.HIGH,

  evaluate({ facts, asOf }, c) {
    const { count, since } = inactiveSessions(facts);
    const severity = matchCountBands(c.bands, count);
    if (!severity) return { hit: null };
    const from = since
      ? `từ ngày ${formatVnDate(since)}`
      : facts.input.enrolledAt
        ? `từ khi vào khóa (${formatVnDate(facts.input.enrolledAt)})`
        : 'từ đầu học kỳ';
    return {
      hit: {
        severity,
        reason: `Chưa học gì trên Moodle ${from} — đã qua ${count} buổi.`,
        inputSnapshot: {
          asOf: vnDateKey(asOf),
          inactiveSessions: count,
          lastLearningDate: since ? vnDateKey(since) : null,
        },
      },
    };
  },
};
