/**
 * npm run explanation-audit -- [--term=HK1_2025] [--out=tệp.json]
 *
 * Kiểm độ đầy đủ thành phần giải thích của MỌI dấu hiệu (`rule_triggers`) trong các lần đánh giá
 * toàn học kỳ (bài báo, RQ3 — docs/bai-bao/tham-dinh-theo-can-cu.md). CHỈ ĐỌC DB (phiên read-only).
 * Mỗi tiêu chí là một kiểm tra máy làm được, không chấm chủ quan:
 *   G1 tên dấu hiệu bằng lời (metadata luật, người dùng không thấy mã luật)
 *   G2 lời giải thích có số liệu cụ thể (`reason` chứa chữ số)
 *   G3 số liệu gốc lưu kèm, mở rộng xem được (`inputSnapshot` ≥ 1 trường)
 *   G4 phạm vi rõ: học phần tồn tại (luật theo học phần) hoặc chính sinh viên (luật theo sinh viên)
 *   G5 mốc dữ liệu truy được (lần đánh giá có `asOf`); ghi thêm số dấu hiệu có ngày dữ liệu riêng
 *   G6 truy vết phiên bản ngưỡng (`ruleVersionId` → phiên bản có `condition`)
 *   G7 mức chạm ngưỡng quy chế nêu rõ trong lời giải thích ("quy chế" / "cấm thi")
 *   G8 cảnh báo chứa dấu hiệu đánh dấu "tham khảo" (`Alert.isReferenceOnly`)
 *   G9 có lời khuyên hành động cho sinh viên theo luật (mẫu email của cố vấn học tập)
 */
import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { Client } from 'pg';
import { getEnv } from '../src/lib/env';
import { RULE_ADVICE } from '../src/modules/alerts/services/student-email-template';
import { getRuleDefinition as getRuleV2 } from '../src/modules/rule-engine/evaluator/rules';
import { getRuleDefinitionV3 } from '../src/modules/rule-engine/evaluator/v3/rules';

/** Luật của bộ 2 hoặc bộ 3 (bộ 3 chỉ có ở học kỳ chạy lại; tên / phạm vi dùng chung). */
const getRuleDefinition = (code: string) => getRuleV2(code) ?? getRuleDefinitionV3(code);

/** Mức "chạm ngưỡng quy chế" (docs/rules/08 — hai loại ngưỡng). */
const REGULATORY: Record<string, string> = {
  'ATT-01': 'CRITICAL',
  'ACA-02': 'CRITICAL',
  'ACA-03': 'CRITICAL',
  'ACA-04': 'CRITICAL',
};
const DATE_KEYS = ['snapshotDate', 'latestDate', 'publishedAt'];

interface TriggerRow {
  rule_code: string;
  severity: string;
  reason: string;
  input_snapshot: Record<string, unknown>;
  scope_id: string;
  student_id: string;
  as_of: Date | null;
  course_exists: boolean;
  version_ok: boolean;
  reference_only: boolean | null;
  run_as_of: Date;
}

const arg = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? null;

function audit(rows: TriggerRow[]) {
  const checks: Record<string, (r: TriggerRow) => boolean | null> = {
    G1: (r) => Boolean(getRuleDefinition(r.rule_code)?.meta.ruleName),
    G2: (r) => /\d/.test(r.reason),
    G3: (r) => Object.keys(r.input_snapshot ?? {}).length > 0,
    G4: (r) => {
      const scope = getRuleDefinition(r.rule_code)?.meta.scope;
      return scope === 'PER_STUDENT' ? r.scope_id === r.student_id : r.course_exists;
    },
    G5: (r) => r.run_as_of instanceof Date,
    G6: (r) => r.version_ok,
    G7: (r) => (REGULATORY[r.rule_code] === r.severity ? /quy chế|cấm thi/i.test(r.reason) : null),
    G8: (r) => r.reference_only === true,
    G9: (r) => Boolean(RULE_ADVICE[r.rule_code]),
  };
  const result: Record<string, { pass: number; applicable: number }> = {};
  for (const [key, check] of Object.entries(checks)) {
    const values = rows.map(check).filter((v): v is boolean => v !== null);
    result[key] = { pass: values.filter(Boolean).length, applicable: values.length };
  }
  const explicitDate = rows.filter((r) =>
    DATE_KEYS.some((k) => r.input_snapshot && k in r.input_snapshot),
  ).length;
  const byRule = rows.reduce<Record<string, number>>((m, r) => {
    m[r.rule_code] = (m[r.rule_code] ?? 0) + 1;
    return m;
  }, {});
  const failures = rows
    .filter((r) => Object.values(checks).some((c) => c(r) === false))
    .map((r) => ({ rule: r.rule_code, severity: r.severity, reason: r.reason }));
  return { signals: rows.length, byRule, checks: result, explicitDate, failures };
}

async function main(): Promise<void> {
  const client = new Client({ connectionString: getEnv().DATABASE_URL });
  await client.connect();
  try {
    await client.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY');
    const { rows } = await client.query<TriggerRow>(
      `SELECT t.rule_code, t.severity, t.reason, t.input_snapshot, t.scope_id, t.student_id,
              EXISTS (SELECT 1 FROM courses c WHERE c.course_id = t.scope_id) AS course_exists,
              EXISTS (SELECT 1 FROM rule_versions v WHERE v.id = t.rule_version_id
                       AND v.rule_code = t.rule_code AND v.condition IS NOT NULL) AS version_ok,
              a.is_reference_only AS reference_only,
              r.as_of AS run_as_of
         FROM rule_triggers t
         JOIN evaluation_runs r ON r.id = t.evaluation_run_id
         LEFT JOIN alerts a ON a.alert_id = t.alert_id
        WHERE r.status = 'COMPLETED' AND r.course_id IS NULL
          AND ($1::text IS NULL OR r.term_id = $1)`,
      [arg('term')],
    );
    const result = audit(rows);
    const out = arg('out');
    if (out) writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
    process.stdout.write(
      `${result.signals} dấu hiệu · theo luật ${JSON.stringify(result.byRule)}\n` +
        `có ngày dữ liệu riêng trong số liệu gốc: ${result.explicitDate}\n`,
    );
    for (const [key, v] of Object.entries(result.checks)) {
      process.stdout.write(`${key}: ${v.pass}/${v.applicable}\n`);
    }
    if (result.failures.length) {
      process.stdout.write(`Không đạt:\n${JSON.stringify(result.failures, null, 2)}\n`);
    }
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`✖ ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
