import type { Metadata } from 'next';
import { PageHeader } from '@/components/page-header';
import { RulesTable } from '@/components/rules/rules-table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UserRole } from '@/db/enums';
import { requireUser } from '@/lib/auth-server';
import { HELP_LINKS } from '@/lib/help-links';
import { RISK_SCORE_RULE_CODE } from '@/modules/rule-engine/evaluator/config';
import { RULE_SETS } from '@/modules/rule-engine/evaluator/rule-sets';
import { RULE_SET_LABELS, ruleDescription, ruleGroupLabel } from '@/modules/rule-engine/labels';
import { listRules, ruleCountOf } from '@/modules/rule-engine/services/rule-query.service';

/** Bộ luật áp dụng cho loại học kỳ nào (docs/rules/08 — 2 bộ chạy song song tới Phase 18). */
const RULE_SET_SCOPE = {
  V3: 'Áp dụng cho học kỳ chạy lại: điểm danh theo buổi, bài và truy cập trên Moodle.',
  V2: 'Áp dụng cho học kỳ thường: điểm danh theo tiết, bài trên LMS và kết quả học phần.',
} as const;

export const metadata: Metadata = { title: 'Cấu hình luật' };

export default async function RulesPage() {
  await requireUser([UserRole.ADMIN]);
  const rules = await listRules();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        helpHref={HELP_LINKS.rules}
        title="Cấu hình luật"
        description={`${ruleCountOf('V3')} luật bộ 3 và ${ruleCountOf('V2')} luật bộ 2, mỗi bộ có cấu hình điểm ưu tiên riêng. Sửa ngưỡng tạo phiên bản mới, phải chạy thử rồi mới kích hoạt.`}
      />
      {RULE_SETS.map((ruleSet) => (
        <Card key={ruleSet} className="shadow-sm">
          <CardHeader>
            <CardTitle>{RULE_SET_LABELS[ruleSet]}</CardTitle>
            <CardDescription>{RULE_SET_SCOPE[ruleSet]}</CardDescription>
          </CardHeader>
          <CardContent>
            <RulesTable
              rules={rules
                .filter((r) => r.ruleSet === ruleSet)
                .map((r) => ({
                  ruleCode: r.ruleCode,
                  href: `/admin/rules/${r.ruleCode}?set=${ruleSet}`,
                  ruleName: r.ruleName,
                  description: ruleDescription(r.ruleCode, ruleSet),
                  groupLabel: ruleGroupLabel(r.ruleGroup, ruleSet),
                  activeVersion: r.activeVersion,
                  activeSince: r.activeSince,
                  activeSeverity: r.ruleCode === RISK_SCORE_RULE_CODE ? null : r.activeSeverity,
                  hasDraft: r.hasDraft,
                }))}
            />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
