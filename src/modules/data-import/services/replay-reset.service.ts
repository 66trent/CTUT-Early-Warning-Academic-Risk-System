import { type EntityManager } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { Term } from '@/db/entities/term.entity';
import { writeAuditLog } from '@/lib/audit';
import { ReplayError, ensureReplaySystemUser } from './replay.service';

/**
 * "Làm lại từ đầu" (Phase 16, docs/rules/09): xóa MỌI dữ liệu gắn 1 học kỳ chạy lại, bảng con trước
 * bảng cha, trong 1 transaction; giữ `Term`, `Course`, file gốc MinIO, Audit Log. Chỉ học kỳ
 * `isReplay`. Câu SQL cố định, chỉ tham số `$1` = mã học kỳ (docs/rules/06).
 */
const ALERTS = 'SELECT alert_id FROM alerts WHERE term_id = $1';
const RUNS = 'SELECT id FROM evaluation_runs WHERE term_id = $1';
const ENROLLMENTS = 'SELECT enrollment_id FROM enrollments WHERE term_id = $1';
const ACTIVITIES = 'SELECT id FROM lms_activities WHERE term_id = $1';
const RESOURCES = 'SELECT id FROM learning_resources WHERE term_id = $1';
const GROUPS = 'SELECT id FROM section_groups WHERE term_id = $1';
const BATCHES = 'SELECT id FROM import_batches WHERE term_id = $1';
const BY_TERM = 'term_id = $1';
const BY_ENROLLMENT = `enrollment_id IN (${ENROLLMENTS})`;

const RESET_STEPS: readonly (readonly [table: string, where: string])[] = [
  ['notifications', `alert_id IN (${ALERTS}) OR evaluation_run_id IN (${RUNS})`],
  ['update_notifications', `${BY_TERM} OR evaluation_run_id IN (${RUNS})`],
  ['interventions', `alert_id IN (${ALERTS})`],
  ['alert_state_history', `alert_id IN (${ALERTS})`],
  ['rule_triggers', BY_TERM],
  ['risk_score_logs', BY_TERM],
  ['alerts', BY_TERM],
  ['evaluation_runs', BY_TERM],
  ['session_attendances', BY_ENROLLMENT],
  ['lms_grades', BY_ENROLLMENT],
  ['lms_quiz_attempts', BY_ENROLLMENT],
  ['lms_assignment_submissions', BY_ENROLLMENT],
  ['resource_views', BY_ENROLLMENT],
  ['daily_activities', BY_ENROLLMENT],
  ['section_group_members', BY_ENROLLMENT],
  ['attendance_summaries', BY_ENROLLMENT],
  ['course_results', BY_ENROLLMENT],
  [
    'content_audiences',
    `${BY_ENROLLMENT} OR activity_id IN (${ACTIVITIES}) OR resource_id IN (${RESOURCES}) OR group_id IN (${GROUPS})`,
  ],
  [
    'lms_due_overrides',
    `${BY_ENROLLMENT} OR activity_id IN (${ACTIVITIES}) OR group_id IN (${GROUPS})`,
  ],
  ['class_sessions', BY_TERM],
  ['lms_activities', BY_TERM],
  ['learning_resources', BY_TERM],
  ['section_groups', BY_TERM],
  ['section_source_coverages', BY_TERM],
  ['attendance_status_maps', BY_TERM],
  ['enrollments', BY_TERM],
  ['import_error_rows', `import_batch_id IN (${BATCHES})`],
  ['import_batch_files', `import_batch_id IN (${BATCHES})`],
  ['moodle_sync_runs', BY_TERM],
  ['moodle_course_links', BY_TERM],
  ['import_batches', BY_TERM],
];

async function assertReplayTerm(em: EntityManager, termId: string): Promise<Term> {
  const term = await em.findOneBy(Term, { termId });
  if (!term) throw new ReplayError(`Không có học kỳ ${termId}.`);
  if (!term.isReplay) {
    throw new ReplayError(
      `${term.termName} là học kỳ thường — "làm lại từ đầu" chỉ cho học kỳ CL….`,
    );
  }
  return term;
}

/** Số dòng sẽ xóa theo bảng (chỉ bảng có dòng) — in ra trước khi hỏi xác nhận. */
export async function countReplayData(termId: string): Promise<Record<string, number>> {
  const em = (await getDataSource()).manager;
  await assertReplayTerm(em, termId);
  const counts: Record<string, number> = {};
  for (const [table, where] of RESET_STEPS) {
    const rows: { n: string }[] = await em.query(
      `SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`,
      [termId],
    );
    const n = Number(rows[0]?.n ?? 0);
    if (n > 0) counts[table] = n;
  }
  return counts;
}

/** Xóa dữ liệu học kỳ chạy lại, đặt `replayWeek = NULL`, ghi Audit Log `REPLAY_RESET`. */
export async function resetReplayTerm(termId: string): Promise<Record<string, number>> {
  const actorId = await ensureReplaySystemUser();
  return (await getDataSource()).transaction(async (em) => {
    const term = await assertReplayTerm(em, termId);
    const deleted: Record<string, number> = {};
    for (const [table, where] of RESET_STEPS) {
      const result: [unknown[], number] = await em.query(`DELETE FROM ${table} WHERE ${where}`, [
        termId,
      ]);
      if (result[1] > 0) deleted[table] = result[1];
    }
    await em.update(Term, { termId }, { replayWeek: null });
    await writeAuditLog(
      {
        actorId,
        action: 'REPLAY_RESET',
        targetType: 'Term',
        targetId: termId,
        detail: { previousWeek: term.replayWeek, deleted },
      },
      em,
    );
    return deleted;
  });
}
