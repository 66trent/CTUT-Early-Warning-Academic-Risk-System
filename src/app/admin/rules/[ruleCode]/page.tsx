import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConditionEditor } from '@/components/rules/condition-editor';
import { RuleConfigurator } from '@/components/rules/rule-configurator';
import { Badge } from '@/components/ui/badge';
import { PageBreadcrumbs } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { RuleStatus, UserRole } from '@/db/enums';
import { requireUser } from '@/lib/auth-server';
import { formatVnDateTime } from '@/lib/dates';
import { isRuleSet } from '@/modules/rule-engine/evaluator/rule-sets';
import {
  RULE_SET_LABELS,
  RULE_STATUS_LABELS,
  ruleDescription,
  ruleGroupLabel,
} from '@/modules/rule-engine/labels';
import { getRuleDetail } from '@/modules/rule-engine/services/rule-query.service';

export const metadata: Metadata = { title: 'Cấu hình luật' };

export default async function RuleDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ ruleCode: string }>;
  searchParams: Promise<{ set?: string }>;
}) {
  await requireUser([UserRole.ADMIN]);
  const ruleCode = decodeURIComponent((await params).ruleCode).slice(0, 20);
  const set = (await searchParams).set;
  const rule = await getRuleDetail(ruleCode, isRuleSet(set) ? set : undefined);
  if (!rule) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <PageBreadcrumbs
          items={[
            { label: 'Cấu hình luật', href: '/admin/rules' },
            { label: `${rule.ruleCode} · ${RULE_SET_LABELS[rule.ruleSet]}` },
          ]}
        />
        <h1 className="mt-2">
          {rule.ruleCode} · {rule.ruleName}
        </h1>
        <p className="mt-1 text-muted-foreground">
          {RULE_SET_LABELS[rule.ruleSet]} · {ruleGroupLabel(rule.ruleGroup, rule.ruleSet)} ·{' '}
          {ruleDescription(rule.ruleCode, rule.ruleSet)}
        </p>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>
            Đang áp dụng {rule.active ? `· phiên bản ${rule.active.version}` : ''}
          </CardTitle>
          <CardDescription>
            {rule.active
              ? `Từ ${formatVnDateTime(rule.active.effectiveFrom)}, cấu hình bởi ${rule.active.configuredBy}.`
              : 'Chưa có phiên bản đang áp dụng.'}
          </CardDescription>
        </CardHeader>
        {/* Chưa có bản nháp: form bên dưới đã điền sẵn giá trị đang áp dụng, không lặp bảng. */}
        {rule.active && rule.draft && (
          <CardContent>
            <ConditionEditor
              ruleCode={rule.ruleCode}
              ruleSet={rule.ruleSet}
              schema={rule.schema}
              value={rule.active.condition}
              readOnly
            />
          </CardContent>
        )}
      </Card>

      <RuleConfigurator rule={rule} />

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Lịch sử phiên bản</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Phiên bản</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Người cấu hình</TableHead>
                  <TableHead>Hiệu lực</TableHead>
                  <TableHead>Chạy thử gần nhất</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rule.versions.map((v) => (
                  <TableRow key={v.id} className="even:bg-muted">
                    <TableCell className="font-medium tabular-nums">v{v.version}</TableCell>
                    <TableCell>
                      <Badge variant={v.status === RuleStatus.ACTIVE ? 'default' : 'outline'}>
                        {RULE_STATUS_LABELS[v.status]}
                      </Badge>
                    </TableCell>
                    <TableCell>{v.configuredBy}</TableCell>
                    <TableCell className="tabular-nums">
                      {v.status === RuleStatus.DRAFT || v.status === RuleStatus.ARCHIVED
                        ? '—'
                        : `${formatVnDateTime(v.effectiveFrom)}${v.effectiveTo ? ` → ${formatVnDateTime(v.effectiveTo)}` : ''}`}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {v.lastDryRunAt ? formatVnDateTime(v.lastDryRunAt) : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
