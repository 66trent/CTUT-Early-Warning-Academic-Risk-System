/**
 * npm run sensitivity -- [--term=HK1_2025] [--as-of=2025-11-20] [--out=tệp.json]
 *
 * Phân tích độ nhạy trọng số RiskScore (bài báo, docs/bai-bao/KE_HOACH_BAI_BAO.md mục 8.2).
 * CHỈ ĐỌC DB (phiên read-only): lấy `risk_score_logs` của 1 lần đánh giá toàn học kỳ (mặc định lần
 * mới nhất), tính lại điểm từ `componentsUsed` (giá trị chuẩn hóa từng nhóm đã lưu) với các bộ trọng
 * số khác, so với trọng số gốc của lần chạy. Không chạy lại luật, không ghi gì.
 *
 * Đo: Kendall τ-b (thứ hạng theo điểm; thứ tự ưu tiên thật = mức cảnh báo rồi điểm), trùng nhóm 10% /
 * 20% đầu, số sinh viên vào/ra nhóm đầu, số sinh viên đổi mức đủ dữ liệu (kỳ vọng 0 — tính chất thiết
 * kế), tách riêng sinh viên PARTIAL (trọng số chia lại trên nhóm còn dữ liệu).
 */
import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { Client } from 'pg';
import { getEnv } from '../src/lib/env';

type Group = 'ATTENDANCE' | 'LMS' | 'ACADEMIC';
interface Component {
  group: Group;
  status: string;
  weight: number;
  normalized: number | null;
}
interface Row {
  studentId: string;
  stored: number | null;
  level: string;
  components: Component[];
  severity: number;
}
type Weights = Record<Group, number>;

const SEVERITY_RANK: Record<string, number> = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };

/** Lưới ±0,1 quanh (0,4; 0,3; 0,3), tổng = 1, mỗi trọng số trong [0,2; 0,5]; thêm trọng số bằng nhau. */
function scenarios(): { name: string; w: Weights }[] {
  const list: { name: string; w: Weights }[] = [];
  for (const a of [0.3, 0.4, 0.5]) {
    for (const l of [0.2, 0.3, 0.4]) {
      const c = Math.round((1 - a - l) * 10) / 10;
      if (c < 0.2 || c > 0.4 || (a === 0.4 && l === 0.3)) continue;
      list.push({ name: `${a}/${l}/${c}`, w: { ATTENDANCE: a, LMS: l, ACADEMIC: c } });
    }
  }
  list.push({ name: 'bằng nhau', w: { ATTENDANCE: 1 / 3, LMS: 1 / 3, ACADEMIC: 1 / 3 } });
  return list;
}

/** Cùng công thức computeRiskScore: chỉ nhóm AVAILABLE, chia lại trọng số. */
function score(components: Component[], w: Weights): number | null {
  const available = components.filter((x) => x.status === 'AVAILABLE');
  const sum = available.reduce((s, x) => s + w[x.group], 0);
  if (available.length === 0 || sum === 0) return null;
  return available.reduce((s, x) => s + w[x.group] * (x.normalized ?? 0), 0) / sum;
}

/** Mức đủ dữ liệu suy từ trạng thái nhóm — không phụ thuộc trọng số (trừ trọng số 0). */
function level(components: Component[], w: Weights): string {
  const applicable = components.filter((x) => x.status !== 'NOT_APPLICABLE');
  const available = components.filter((x) => x.status === 'AVAILABLE' && w[x.group] > 0);
  if (available.length === 0) return 'INSUFFICIENT';
  return available.length === applicable.length ? 'FULL' : 'PARTIAL';
}

/** Kendall τ-b, O(n²) — đủ cho 5.000 sinh viên. */
function kendallTauB(x: number[], y: number[]): number {
  let concordant = 0;
  let discordant = 0;
  let tieX = 0;
  let tieY = 0;
  for (let i = 0; i < x.length; i += 1) {
    for (let j = i + 1; j < x.length; j += 1) {
      const dx = Math.sign(x[i] - x[j]);
      const dy = Math.sign(y[i] - y[j]);
      if (dx === 0 && dy === 0) continue;
      if (dx === 0) tieX += 1;
      else if (dy === 0) tieY += 1;
      else if (dx === dy) concordant += 1;
      else discordant += 1;
    }
  }
  const denom = Math.sqrt((concordant + discordant + tieX) * (concordant + discordant + tieY));
  return denom === 0 ? 1 : (concordant - discordant) / denom;
}

/** Nhóm p% đầu theo khóa giảm dần; hòa tách bằng mã sinh viên (ổn định). */
function topSet(ids: string[], key: number[], fraction: number): Set<string> {
  const k = Math.ceil(ids.length * fraction);
  const order = ids
    .map((id, i) => ({ id, v: key[i] }))
    .sort((a, b) => b.v - a.v || a.id.localeCompare(b.id));
  return new Set(order.slice(0, k).map((o) => o.id));
}

function overlap(a: Set<string>, b: Set<string>): number {
  let n = 0;
  for (const id of a) if (b.has(id)) n += 1;
  return n;
}

const arg = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? null;

async function loadRows(client: Client): Promise<{ run: Record<string, unknown>; rows: Row[] }> {
  const term = arg('term');
  const asOf = arg('as-of');
  const runs = await client.query<{ id: string; term_id: string; as_of: Date }>(
    `SELECT id, term_id, as_of FROM evaluation_runs
      WHERE status = 'COMPLETED' AND course_id IS NULL
        AND ($1::text IS NULL OR term_id = $1)
        AND ($2::text IS NULL OR (as_of AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = $2::date)
      ORDER BY created_at DESC LIMIT 1`,
    [term, asOf],
  );
  const run = runs.rows[0];
  if (!run) throw new Error('Không tìm thấy lần đánh giá toàn học kỳ phù hợp.');
  const logs = await client.query<{
    student_id: string;
    risk_score_value: number | null;
    data_completeness_level: string;
    components_used: Component[];
    severity: string | null;
  }>(
    `SELECT l.student_id, l.risk_score_value, l.data_completeness_level, l.components_used,
            t.severity
       FROM risk_score_logs l
       -- Mức cao nhất của các dấu hiệu CHÍNH lần chạy này (mức cảnh báo hiện tại có thể đã đổi
       -- ở lần chạy sau).
       LEFT JOIN LATERAL (
         SELECT rt.severity FROM rule_triggers rt
          WHERE rt.evaluation_run_id = l.evaluation_run_id AND rt.student_id = l.student_id
          ORDER BY rt.severity DESC LIMIT 1
       ) t ON TRUE
      WHERE l.evaluation_run_id = $1`,
    [run.id],
  );
  const rows = logs.rows.map((r) => ({
    studentId: r.student_id,
    stored: r.risk_score_value,
    level: r.data_completeness_level,
    components: r.components_used,
    severity: r.severity ? (SEVERITY_RANK[r.severity] ?? 0) : 0,
  }));
  return { run: { id: run.id, termId: run.term_id, asOf: run.as_of }, rows };
}

function analyse(rows: Row[]) {
  const scored = rows.filter((r) => r.stored !== null);
  const base = scored[0]?.components.reduce(
    (w, c) => ({ ...w, [c.group]: c.weight }),
    {} as Weights,
  );
  if (!base) throw new Error('Lần chạy không có điểm rủi ro.');
  const ids = scored.map((r) => r.studentId);
  const baseScore = scored.map((r) => score(r.components, base) ?? 0);
  const maxDiff = Math.max(...scored.map((r, i) => Math.abs((r.stored ?? 0) - baseScore[i])));
  // Thứ tự ưu tiên thật của danh sách: mức cảnh báo giảm dần rồi điểm giảm dần.
  const priority = (s: number[]) => scored.map((r, i) => r.severity * 10 + s[i]);
  const basePriority = priority(baseScore);
  const partialIdx = scored.flatMap((r, i) => (r.level === 'PARTIAL' ? [i] : []));
  const baseTop10 = topSet(ids, baseScore, 0.1);
  const baseTop20 = topSet(ids, baseScore, 0.2);

  const results = scenarios().map(({ name, w }) => {
    const s = scored.map((r) => score(r.components, w) ?? 0);
    const top10 = topSet(ids, s, 0.1);
    const top20 = topSet(ids, s, 0.2);
    const pick = (arr: number[], idx: number[]) => idx.map((i) => arr[i]);
    return {
      scenario: name,
      weights: w,
      tauScore: kendallTauB(baseScore, s),
      tauPriority: kendallTauB(basePriority, priority(s)),
      tauPartial:
        partialIdx.length > 1
          ? kendallTauB(pick(baseScore, partialIdx), pick(s, partialIdx))
          : null,
      top10Size: baseTop10.size,
      top10Overlap: overlap(baseTop10, top10),
      top20Size: baseTop20.size,
      top20Overlap: overlap(baseTop20, top20),
      levelChanged: rows.filter((r) => level(r.components, w) !== r.level).length,
      maxScoreShift: Math.max(...s.map((v, i) => Math.abs(v - baseScore[i]))),
    };
  });
  const levels = rows.reduce<Record<string, number>>((m, r) => {
    m[r.level] = (m[r.level] ?? 0) + 1;
    return m;
  }, {});
  const tiedPairs = new Set(baseScore.map((v) => v.toFixed(12))).size;
  return {
    students: rows.length,
    scored: scored.length,
    levels,
    distinctScores: tiedPairs,
    withAlert: scored.filter((r) => r.severity > 0).length,
    baseWeights: base,
    baseCheckMaxDiff: maxDiff,
    results,
  };
}

const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(1).replace('.', ',')}%`;
const num = (x: number | null) => (x === null ? '—' : x.toFixed(3).replace('.', ','));

async function main(): Promise<void> {
  const client = new Client({ connectionString: getEnv().DATABASE_URL });
  await client.connect();
  try {
    await client.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY');
    const { run, rows } = await loadRows(client);
    const result = { run, ...analyse(rows) };
    const out = arg('out');
    if (out) writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
    process.stdout.write(
      `Lần chạy ${String(run.termId)} mốc ${new Date(run.asOf as Date).toISOString()}: ` +
        `${result.students} SV, có điểm ${result.scored}, mức ${JSON.stringify(result.levels)}, ` +
        `có dấu hiệu ${result.withAlert}, giá trị điểm khác nhau ${result.distinctScores}; ` +
        `kiểm tính lại = lưu: lệch tối đa ${result.baseCheckMaxDiff.toExponential(1)}\n\n`,
    );
    process.stdout.write(
      '| Trọng số (điểm danh/LMS/học lực) | τ-b điểm | τ-b ưu tiên | τ-b PARTIAL | Trùng 10% đầu | Trùng 20% đầu | Đổi mức đủ dữ liệu | Lệch điểm tối đa |\n|---|---|---|---|---|---|---|---|\n',
    );
    for (const r of result.results) {
      process.stdout.write(
        `| ${r.scenario} | ${num(r.tauScore)} | ${num(r.tauPriority)} | ${num(r.tauPartial)} | ` +
          `${r.top10Overlap}/${r.top10Size} (${pct(r.top10Overlap, r.top10Size)}) | ` +
          `${r.top20Overlap}/${r.top20Size} (${pct(r.top20Overlap, r.top20Size)}) | ${r.levelChanged} | ${num(r.maxScoreShift)} |\n`,
      );
    }
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`✖ ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
