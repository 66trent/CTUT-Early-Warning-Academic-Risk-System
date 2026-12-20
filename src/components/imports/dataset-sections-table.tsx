import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export interface DatasetSectionsView {
  parts: { key: string; label: string }[];
  sections: { sectionCode: string; courseId: string; courseName: string; counts: number[] }[];
}

/**
 * Số dòng hợp lệ của bộ dữ liệu chuẩn: mỗi dòng 1 file chuẩn, mỗi cột 1 lớp học phần (thường 1–5
 * lớp — xoay bảng để 14 file không tràn ngang). "—" = không có file / không có dòng.
 */
export function DatasetSectionsTable({ parts, sections }: DatasetSectionsView) {
  if (sections.length === 0) return null;
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>File</TableHead>
            {sections.map((s) => (
              <TableHead key={s.sectionCode} className="text-right">
                <span className="inline-flex flex-col items-end">
                  <span className="tabular-nums">{s.sectionCode}</span>
                  <span className="text-xs font-normal text-muted-foreground">{s.courseName}</span>
                </span>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {parts.map((part, i) => (
            <TableRow key={part.key} className="even:bg-muted">
              <TableCell>
                <span className="inline-flex flex-col">
                  <span>{part.label}</span>
                  <span className="text-xs text-muted-foreground">{part.key}.csv</span>
                </span>
              </TableCell>
              {sections.map((s) => (
                <TableCell key={s.sectionCode} className="text-right tabular-nums">
                  {s.counts[i] ? s.counts[i] : '—'}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
