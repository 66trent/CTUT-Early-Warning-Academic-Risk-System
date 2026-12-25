/**
 * Số liệu luồng dữ liệu Moodle → cảnh báo cho trang Kết nối Moodle (Phase 18b — docs/rules/07, 12): số
 * trên từng bước, thời gian phản ứng ĐO từ giờ thật, dòng "Vừa diễn ra". Chỉ đọc.
 */
import { getDataSource } from '@/db/data-source';
import { type MoodleSyncTrigger, RuleStatus } from '@/db/enums';
import { type ChangeCounts, median, MOODLE_RANGES, type MoodleRange } from '../moodle-presentation';

const RANGE_HOURS: Record<Exclude<MoodleRange, 'term'>, number> = { '24h': 24, '7d': 24 * 7 };

const sinceOf = (range: MoodleRange, now: Date): Date =>
  range === 'term' ? new Date(0) : new Date(now.getTime() - RANGE_HOURS[range] * 3_600_000);

const q = async <T>(sql: string, params: unknown[]): Promise<T[]> =>
  (await getDataSource()).query<T[]>(sql, params);

/**
 * 1 lớp của 1 lần đồng bộ, kèm đợt nhập và lần đánh giá ĐẦU TIÊN của cả học kỳ bắt đầu sau khi đợt nhập
 * xong (lần đó chắc chắn đã thấy dữ liệu này).
 */
const COURSE_READS = `
  SELECT r.id AS run_id, r.trigger, r.mode, r.created_at, c->>'sectionCode' AS section,
         c->>'courseId' AS course_id, c->>'linkId' AS link_id, c->>'error' AS error,
         COALESCE((c->>'skipped')::boolean, false) AS skipped,
         COALESCE((c->>'readAt')::timestamptz, r.finished_at, r.created_at) AS read_at,
         CASE WHEN jsonb_typeof(c->'changes') = 'object' THEN (c->'changes') - 'items' END AS changes,
         b.id AS batch_id, b.status AS batch_status, b.success_rows, b.error_rows,
         b.completed_at AS loaded_at, (b.summary->>'confirmedAt') IS NOT NULL AS confirmed,
         e.id AS evaluation_id, e.trigger AS evaluation_trigger, e.finished_at AS evaluated_at,
         e.alerts_created
  FROM moodle_sync_runs r
  CROSS JOIN LATERAL jsonb_array_elements(COALESCE(r.stats->'courses', '[]'::jsonb)) c
  LEFT JOIN import_batches b ON b.id = (r.batch_ids->>(c->>'sectionCode'))::uuid
  LEFT JOIN LATERAL (
    SELECT x.id, x.trigger, x.finished_at, x.alerts_created
    FROM evaluation_runs x
    WHERE x.term_id = r.term_id AND x.course_id IS NULL AND x.status = 'COMPLETED'
      AND b.status IN ('LOADED', 'RECONCILED') AND x.started_at >= b.completed_at
    ORDER BY x.started_at LIMIT 1
  ) e ON true
  WHERE r.term_id = $1 AND r.created_at >= $2`;

// ── Luồng 5 bước ────────────────────────────────────────────────────────────────────────

export type RuleSource = 'ATTENDANCE' | 'ACTIVITY' | 'ACCESS' | 'COMBINED';
const SOURCE_OF_PREFIX: Record<string, RuleSource> = {
  ATT: 'ATTENDANCE',
  LMS: 'ACTIVITY',
  ENG: 'ACCESS',
  COMB: 'COMBINED',
};

export interface RuleSourceDto {
  source: RuleSource;
  /** Luật đang áp dụng dùng nguồn dữ liệu này. */
  rules: { code: string; name: string }[];
  /** Số dấu hiệu ở lần đánh giá cả học kỳ gần nhất. */
  signals: number;
}

export interface MoodleFlowDto {
  range: MoodleRange;
  /** Sự kiện Moodle gửi sang, của các lớp thuộc học kỳ này. */
  events: number;
  lastEventAt: string | null;
  /** Số lần đọc mà các sự kiện trên được gom thành. */
  eventReads: number;
  checkedBatches: number;
  errorRows: number;
  loadedBatches: number;
  loadedRows: number;
  evaluations: number;
  alertsCreated: number;
  openAlerts: number;
  /** Từ lúc có thay đổi trên Moodle tới lúc đánh giá xong — trung vị, đo từ giờ thật. */
  reaction: { medianSeconds: number; samples: number } | null;
  sources: RuleSourceDto[];
  /** Mốc dữ liệu của lần đánh giá gần nhất. */
  evaluatedAsOf: string | null;
}

interface FlowTotals {
  eventReads: number;
  checked: number;
  errorRows: number;
  loaded: number;
  loadedRows: number;
  evaluations: number;
  created: number;
}

async function loadTotals(termId: string, since: Date): Promise<FlowTotals> {
  const [row] = await q<FlowTotals>(
    `WITH reads AS (${COURSE_READS}),
     batches AS (SELECT DISTINCT ON (batch_id) * FROM reads WHERE batch_id IS NOT NULL),
     evals AS (
       SELECT DISTINCT ON (evaluation_id) alerts_created
       FROM batches WHERE evaluation_id IS NOT NULL
     )
     SELECT
       (SELECT count(*)::int FROM moodle_sync_runs r
         WHERE r.term_id = $1 AND r.created_at >= $2 AND r.trigger = 'EVENT' AND EXISTS (
           SELECT 1 FROM moodle_event_inbox i
           JOIN moodle_course_links l ON l.moodle_course_id = i.moodle_course_id AND l.term_id = $1
           WHERE i.outcome = 'QUEUED' AND i.received_at <= r.created_at
             AND i.received_at > r.created_at - interval '10 minutes')) AS "eventReads",
       (SELECT count(*)::int FROM batches WHERE batch_status NOT IN ('UPLOADING', 'VALIDATING')) AS checked,
       (SELECT COALESCE(sum(error_rows), 0)::int FROM batches) AS "errorRows",
       (SELECT count(*)::int FROM batches WHERE batch_status IN ('LOADED', 'RECONCILED')) AS loaded,
       (SELECT COALESCE(sum(success_rows), 0)::int FROM batches
         WHERE batch_status IN ('LOADED', 'RECONCILED')) AS "loadedRows",
       (SELECT count(*)::int FROM evals) AS evaluations,
       (SELECT COALESCE(sum(alerts_created), 0)::int FROM evals) AS created`,
    [termId, since],
  );
  return row;
}

/**
 * Thời gian phản ứng của từng đợt nhập do sự kiện: từ sự kiện SỚM NHẤT của nhóm (giờ Moodle) tới lúc lần
 * đánh giá tự động đầu tiên có dữ liệu đó chạy xong. Nhóm = sự kiện nhận sau lần đọc trước của lớp.
 */
async function loadReactions(termId: string, since: Date): Promise<number[]> {
  const rows = await q<{ seconds: string }>(
    `WITH reads AS (${COURSE_READS})
     SELECT EXTRACT(EPOCH FROM (r.evaluated_at - ev.first_at)) AS seconds
     FROM reads r
     JOIN moodle_course_links l ON l.id = r.link_id::uuid
     CROSS JOIN LATERAL (
       SELECT min(i.occurred_at) AS first_at
       FROM moodle_event_inbox i
       WHERE i.moodle_course_id = l.moodle_course_id AND i.outcome = 'QUEUED'
         AND i.received_at <= r.created_at
         AND i.received_at > COALESCE(
           (SELECT max(p.created_at) FROM moodle_sync_runs p
            WHERE p.term_id = $1 AND p.created_at < r.created_at
              AND p.stats->'courses' @> jsonb_build_array(jsonb_build_object('linkId', r.link_id))),
           r.created_at - interval '1 day')
     ) ev
     WHERE r.trigger = 'EVENT' AND r.evaluation_trigger = 'AUTO_AFTER_IMPORT'
       AND ev.first_at IS NOT NULL AND r.evaluated_at > ev.first_at
     ORDER BY r.created_at DESC LIMIT 200`,
    [termId, since],
  );
  return rows.map((r) => Number(r.seconds));
}

async function loadSources(
  termId: string,
): Promise<{ sources: RuleSourceDto[]; evaluatedAsOf: string | null }> {
  const rules = await q<{ code: string; name: string }>(
    `SELECT r.rule_code AS code, r.rule_name AS name FROM rules r
     WHERE EXISTS (SELECT 1 FROM rule_versions v WHERE v.rule_code = r.rule_code AND v.status = $1)
     ORDER BY r.rule_code`,
    [RuleStatus.ACTIVE],
  );
  const [latest] = await q<{ id: string; asOf: Date }>(
    `SELECT id, as_of AS "asOf" FROM evaluation_runs
     WHERE term_id = $1 AND course_id IS NULL AND status = 'COMPLETED'
     ORDER BY finished_at DESC LIMIT 1`,
    [termId],
  );
  const signals = latest
    ? await q<{ prefix: string; n: number }>(
        `SELECT split_part(rule_code, '-', 1) AS prefix, count(*)::int AS n
         FROM rule_triggers WHERE evaluation_run_id = $1 GROUP BY 1`,
        [latest.id],
      )
    : [];
  const count = new Map(signals.map((s) => [s.prefix, s.n]));
  return {
    evaluatedAsOf: latest?.asOf.toISOString() ?? null,
    sources: Object.entries(SOURCE_OF_PREFIX).map(([prefix, source]) => ({
      source,
      rules: rules.filter((r) => r.code.startsWith(`${prefix}-`)),
      signals: count.get(prefix) ?? 0,
    })),
  };
}

async function loadEvents(
  termId: string,
  since: Date,
): Promise<{ total: number; lastAt: Date | null }> {
  const [row] = await q<{ total: number; lastAt: Date | null }>(
    `SELECT (count(*) FILTER (WHERE i.received_at >= $2))::int AS total, max(i.received_at) AS "lastAt"
     FROM moodle_event_inbox i
     WHERE i.outcome = 'QUEUED' AND i.moodle_course_id IN
       (SELECT moodle_course_id FROM moodle_course_links WHERE term_id = $1 AND enabled)`,
    [termId, since],
  );
  return row;
}

/** Khoảng thời gian ngắn nhất có hoạt động — mở trang là thấy số, không thấy toàn số 0. */
export async function defaultRange(termId: string, now = new Date()): Promise<MoodleRange> {
  const [row] = await q<{ lastAt: Date | null }>(
    `SELECT max(created_at) AS "lastAt" FROM moodle_sync_runs WHERE term_id = $1`,
    [termId],
  );
  const lastAt = row?.lastAt;
  if (!lastAt) return '24h';
  return MOODLE_RANGES.find((r) => lastAt >= sinceOf(r, now)) ?? 'term';
}

export async function getMoodleFlow(
  termId: string,
  range: MoodleRange,
  now = new Date(),
): Promise<MoodleFlowDto> {
  const since = sinceOf(range, now);
  const [totals, reactions, events, sources, open] = await Promise.all([
    loadTotals(termId, since),
    loadReactions(termId, since),
    loadEvents(termId, since),
    loadSources(termId),
    q<{ n: number }>(
      `SELECT count(*)::int AS n FROM alerts
       WHERE term_id = $1 AND status IN ('OPEN', 'REOPENED', 'ACKNOWLEDGED', 'IN_PROGRESS')`,
      [termId],
    ),
  ]);
  const mid = median(reactions);
  return {
    range,
    events: events.total,
    lastEventAt: events.lastAt?.toISOString() ?? null,
    eventReads: totals.eventReads,
    checkedBatches: totals.checked,
    errorRows: totals.errorRows,
    loadedBatches: totals.loaded,
    loadedRows: totals.loadedRows,
    evaluations: totals.evaluations,
    alertsCreated: totals.created,
    openAlerts: open[0]?.n ?? 0,
    reaction: mid === null ? null : { medianSeconds: mid, samples: reactions.length },
    ...sources,
  };
}

// ── Vừa diễn ra ─────────────────────────────────────────────────────────────────────────

export type ActivityStatus =
  /** Moodle không trả lời → cả nhóm lớp chưa đọc. */
  | 'UNREACHABLE'
  /** Không đọc được riêng lớp này. */
  | 'ERROR'
  | 'CHECKING'
  | 'WAITING'
  | 'REJECTED'
  | 'DISCARDED'
  | 'LOADING'
  /** Đã nhập, chưa có lần đánh giá nào chạy xong sau đó. */
  | 'LOADED'
  | 'EVALUATED';

export interface MoodleActivityDto {
  id: string;
  runId: string;
  linkId: string | null;
  sectionCode: string | null;
  courseName: string | null;
  at: string;
  trigger: MoodleSyncTrigger;
  /** Có sự kiện từ Moodle trước lần đọc này; không có = đọc vì vừa bật đồng bộ hoặc đọc bù. */
  fromEvent: boolean;
  status: ActivityStatus;
  changes: ChangeCounts | null;
  /** Số lớp của nhóm (chỉ `UNREACHABLE`). */
  sections: number;
  error: string | null;
  /** Cảnh báo mới / tăng mức hoặc mở lại nhờ lần đánh giá có dữ liệu này. */
  evaluation: { finishedAt: string; created: number; raised: number } | null;
}

interface ActivityRow {
  runId: string;
  linkId: string | null;
  section: string;
  courseName: string | null;
  at: Date;
  trigger: MoodleSyncTrigger;
  skipped: boolean;
  sections: number;
  error: string | null;
  changes: ChangeCounts | null;
  batchStatus: string | null;
  confirmed: boolean | null;
  evaluatedAt: Date | null;
  created: number | null;
  raised: number;
  fromEvent: boolean;
}

function statusOf(r: ActivityRow): ActivityStatus {
  if (r.skipped) return 'UNREACHABLE';
  if (r.error) return 'ERROR';
  switch (r.batchStatus) {
    case 'UPLOADING':
    case 'VALIDATING':
      return 'CHECKING';
    case 'STAGED':
      return r.confirmed ? 'LOADING' : 'WAITING';
    case 'REJECTED':
      return 'REJECTED';
    case 'DISCARDED':
    case 'ROLLED_BACK':
      return 'DISCARDED';
    default:
      return r.evaluatedAt ? 'EVALUATED' : 'LOADED';
  }
}

/** Mỗi dòng = 1 lớp có thay đổi / lỗi trong 1 lần đọc; các lớp cùng mất kết nối gộp 1 dòng. */
export async function listMoodleActivity(
  termId: string,
  options: { limit?: number; linkId?: string } = {},
): Promise<MoodleActivityDto[]> {
  const rows = await q<ActivityRow>(
    `WITH reads AS (${COURSE_READS}),
     shown AS (
       SELECT run_id, link_id, section, trigger, read_at, false AS skipped, 1 AS sections, error,
              changes, batch_status, confirmed, evaluated_at, alerts_created, evaluation_id, created_at
       FROM reads WHERE NOT skipped AND (batch_id IS NOT NULL OR error IS NOT NULL)
         AND ($4::text IS NULL OR link_id = $4)
       UNION ALL
       SELECT run_id, NULL, NULL, trigger, max(read_at), true, count(*)::int, max(error),
              NULL, NULL, NULL, NULL, NULL, NULL, max(created_at)
       FROM reads WHERE skipped AND ($4::text IS NULL OR link_id = $4) GROUP BY run_id, trigger
     )
     SELECT s.run_id AS "runId", s.link_id AS "linkId", s.section, l.course_name AS "courseName",
            s.read_at AS at, s.trigger, s.skipped, s.sections, s.error, s.changes,
            s.batch_status AS "batchStatus", s.confirmed, s.evaluated_at AS "evaluatedAt",
            s.alerts_created AS created,
            (SELECT count(DISTINCT n.alert_id)::int FROM notifications n
             WHERE n.evaluation_run_id = s.evaluation_id
               AND n.event IN ('REOPENED', 'SEVERITY_INCREASED')) AS raised,
            EXISTS (SELECT 1 FROM moodle_event_inbox i
                    WHERE i.moodle_course_id = l.moodle_course_id AND i.outcome = 'QUEUED'
                      AND i.received_at <= s.created_at
                      AND i.received_at > s.created_at - interval '10 minutes') AS "fromEvent"
     FROM shown s LEFT JOIN moodle_course_links l ON l.id = s.link_id::uuid
     ORDER BY s.read_at DESC LIMIT $3`,
    [termId, new Date(0), options.limit ?? 12, options.linkId ?? null],
  );
  return rows.map((r) => ({
    id: `${r.runId}:${r.section ?? '*'}`,
    runId: r.runId,
    linkId: r.linkId,
    sectionCode: r.section,
    courseName: r.courseName,
    at: r.at.toISOString(),
    trigger: r.trigger,
    fromEvent: r.fromEvent,
    status: statusOf(r),
    changes: r.changes,
    sections: r.sections,
    error: r.error,
    evaluation: r.evaluatedAt
      ? {
          finishedAt: r.evaluatedAt.toISOString(),
          created: r.created ?? 0,
          raised: r.raised,
        }
      : null,
  }));
}

/**
 * Dấu "có gì mới" của học kỳ: đổi khi có lần đồng bộ / đợt nhập / lần đánh giá / liên kết / trạng thái
 * kết nối thay đổi. Trang hỏi mỗi 5 giây nên chỉ đọc cột có chỉ mục, không tính toán.
 */
export async function getMoodlePulse(termId: string): Promise<string> {
  const [row] = await q<{ pulse: string }>(
    `SELECT md5(concat_ws('|',
       (SELECT concat(count(*), max(created_at), max(heartbeat_at), max(finished_at)) FROM moodle_sync_runs WHERE term_id = $1),
       (SELECT concat(count(*), string_agg(status::text || COALESCE(summary->>'confirmedAt', ''), ',' ORDER BY id))
          FROM (SELECT id, status, summary FROM import_batches
                WHERE term_id = $1 AND source = 'MOODLE' ORDER BY created_at DESC LIMIT 200) b),
       (SELECT concat(count(*), max(finished_at), max(started_at)) FROM evaluation_runs WHERE term_id = $1),
       (SELECT concat(count(*), max(updated_at)) FROM moodle_course_links WHERE term_id = $1),
       (SELECT concat(status, since) FROM moodle_connection_state LIMIT 1)
     )) AS pulse`,
    [termId],
  );
  return row.pulse;
}
