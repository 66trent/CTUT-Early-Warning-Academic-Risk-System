import { getDataSource } from '@/db/data-source';
import { Alert } from '@/db/entities/alert.entity';
import { EvaluationRun } from '@/db/entities/evaluation-run.entity';
import { RuleTrigger } from '@/db/entities/rule-trigger.entity';
import { AlertStatus } from '@/db/enums';

/** Tóm tắt 1 tuần chạy lại để in ra terminal (Phase 16, docs/rules/12). */
export interface ReplayRunSummary {
  totalStudents: number;
  insufficient: number;
  alertsCreated: number;
  alertsUpdated: number;
  /** Sinh viên có dấu hiệu ở tuần này mà chưa có ở tuần nào trước — ổn định khi chạy lại cùng tuần. */
  newlyFlagged: number;
  /** Cảnh báo đang mở (chưa đóng) của học kỳ, theo mức. */
  openBySeverity: Record<string, number>;
  /** Số sinh viên có dấu hiệu theo luật ở tuần này. */
  studentsByRule: Record<string, number>;
  warningsByCode: Record<string, number>;
}

const OPEN_STATUSES = [
  AlertStatus.OPEN,
  AlertStatus.ACKNOWLEDGED,
  AlertStatus.IN_PROGRESS,
  AlertStatus.REOPENED,
];

export async function summarizeReplayRun(runId: string): Promise<ReplayRunSummary> {
  const ds = await getDataSource();
  const run = await ds.getRepository(EvaluationRun).findOneByOrFail({ id: runId });
  const byRule = await ds
    .getRepository(RuleTrigger)
    .createQueryBuilder('t')
    .select('t.ruleCode', 'ruleCode')
    .addSelect('COUNT(DISTINCT t.studentId)', 'students')
    .where('t.evaluationRunId = :runId', { runId })
    .groupBy('t.ruleCode')
    .orderBy('t.ruleCode')
    .getRawMany<{ ruleCode: string; students: string }>();
  const newly = await ds
    .getRepository(RuleTrigger)
    .createQueryBuilder('t')
    .select('COUNT(DISTINCT t.studentId)', 'n')
    .where('t.evaluationRunId = :runId', { runId })
    .andWhere(
      `NOT EXISTS (SELECT 1 FROM rule_triggers p JOIN evaluation_runs r ON r.id = p.evaluation_run_id
        WHERE r.term_id = :termId AND r.replay_week < :week AND p.student_id = t.student_id)`,
      { termId: run.termId, week: run.replayWeek ?? 0 },
    )
    .getRawOne<{ n: string }>();
  const open = await ds
    .getRepository(Alert)
    .createQueryBuilder('a')
    .select('a.severity', 'severity')
    .addSelect('COUNT(*)', 'n')
    .where('a.termId = :termId', { termId: run.termId })
    .andWhere('a.status IN (:...statuses)', { statuses: OPEN_STATUSES })
    .groupBy('a.severity')
    .getRawMany<{ severity: string; n: string }>();
  const warningsByCode: Record<string, number> = {};
  for (const w of run.dataWarnings ?? [])
    warningsByCode[w.code] = (warningsByCode[w.code] ?? 0) + (w.count ?? 1);
  return {
    totalStudents: run.totalStudents,
    insufficient: run.insufficientCount,
    alertsCreated: run.alertsCreated,
    alertsUpdated: run.alertsUpdated,
    newlyFlagged: Number(newly?.n ?? 0),
    openBySeverity: Object.fromEntries(open.map((r) => [r.severity, Number(r.n)])),
    studentsByRule: Object.fromEntries(byRule.map((r) => [r.ruleCode, Number(r.students)])),
    warningsByCode,
  };
}
