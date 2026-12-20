/**
 * Báo cáo kiểm tra chéo của lệnh ghép (docs/rules/12): mỗi mục 1 mã, mức, tiêu đề dễ hiểu và chi
 * tiết. Báo cáo là file riêng, không nạp vào hệ thống.
 */

export type CheckLevel = 'ERROR' | 'WARN' | 'INFO';

export interface CheckItem {
  level: CheckLevel;
  code: string;
  title: string;
  details: string[];
}

/** Gom mục kiểm tra; cùng mã → gộp chi tiết. */
export class CheckList {
  readonly items: CheckItem[] = [];

  add(level: CheckLevel, code: string, title: string, details: string[] = []): void {
    const found = this.items.find((i) => i.code === code && i.title === title);
    if (found) found.details.push(...details);
    else this.items.push({ level, code, title, details: [...details] });
  }

  get hasErrors(): boolean {
    return this.items.some((i) => i.level === 'ERROR');
  }
}
