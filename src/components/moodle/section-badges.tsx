import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { CompareVerdict } from '@/modules/data-import/moodle-presentation';
import type {
  MoodleSectionDto,
  SectionState,
} from '@/modules/data-import/services/moodle-overview.service';

const NEUTRAL = 'bg-secondary text-secondary-foreground';
const WARN = 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300';
const BAD = 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300';
const GOOD = 'bg-primary-soft text-primary';

export const MODE_LABELS: Record<MoodleSectionDto['mode'], string> = {
  AUTO: 'Tự động',
  MANUAL: 'Thủ công',
  OFF: 'Không đồng bộ',
};

const STATES: Record<SectionState, { label: string; className: string }> = {
  OFF: { label: 'Không đồng bộ', className: NEUTRAL },
  READING: { label: 'Đang đọc', className: NEUTRAL },
  REVIEW: { label: 'Cần xử lý', className: WARN },
  ERROR: { label: 'Lỗi đọc', className: BAD },
  WAITING: { label: 'Chờ xác nhận', className: WARN },
  NEW_DATA: { label: 'Có dữ liệu mới', className: WARN },
  NEVER: { label: 'Chưa đọc', className: NEUTRAL },
  OK: { label: 'Đã cập nhật', className: GOOD },
};

export function SectionStateBadge({ state }: { state: SectionState }) {
  const { label, className } = STATES[state];
  return (
    <Badge variant="unstyled" className={cn('border-transparent', className)}>
      {label}
    </Badge>
  );
}

const VERDICTS: Record<CompareVerdict, { label: string; className: string }> = {
  MATCH: { label: 'Khớp', className: GOOD },
  MISSING: { label: 'Thiếu', className: BAD },
  EXTRA: { label: 'Dư', className: WARN },
};

export function VerdictBadge({ verdict }: { verdict: CompareVerdict }) {
  const { label, className } = VERDICTS[verdict];
  return (
    <Badge variant="unstyled" className={cn('border-transparent', className)}>
      {label}
    </Badge>
  );
}
