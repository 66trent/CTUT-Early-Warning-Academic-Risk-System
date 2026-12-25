/**
 * Phần "cấu trúc khóa" của bộ dữ liệu chuẩn (không theo sinh viên): nhóm, buổi, bài, hạn riêng
 * theo nhóm, tài liệu, ký hiệu điểm danh — đọc từ sao lưu, đối chiếu nhật ký. Hàm thuần.
 */
import type { CourseBackup, BackupModule } from './backup';
import { CheckList } from './checks';
import {
  activityKeyOf,
  groupKeyOf,
  normalizeName,
  resourceKeyOf,
  sessionKeyOf,
  uniqueKey,
} from './keys';
import type { LogEvent } from './logs';
import { vnDate, vnIso } from './time';

export interface GroupInfo {
  id: number;
  key: string;
  name: string;
}

export interface SessionInfo {
  id: number;
  key: string;
  start: number;
  end: number;
  earlySeconds: number;
  groupId: number;
}

export interface ActivityInfo {
  cmid: number;
  key: string;
  type: 'QUIZ' | 'ASSIGNMENT';
  module: BackupModule;
  groupIds: number[] | null;
  gradeItemId: number | null;
  maxScore: number | null;
}

export interface ResourceInfo {
  cmid: number;
  key: string;
  type: string;
  module: BackupModule;
  audience: Audience;
}

export const RESOURCE_TYPES: Record<string, string> = {
  resource: 'FILE',
  url: 'URL',
  page: 'PAGE',
  folder: 'FOLDER',
  book: 'BOOK',
  imscp: 'OTHER',
};

export interface Audience {
  groupIds: number[] | null;
  dateFrom: number | null;
  unknown: string[];
}

interface Condition {
  type?: string;
  id?: number;
  d?: string;
  t?: number;
  op?: string;
  c?: Condition[];
}

/** Giới hạn truy cập (JSON availability của Moodle) → áp dụng cho nhóm nào + mở từ ngày nào. */
export function audienceOf(json: string, backup: CourseBackup): Audience {
  if (!json) return { groupIds: null, dateFrom: null, unknown: [] };
  let tree: Condition;
  try {
    tree = JSON.parse(json) as Condition;
  } catch {
    return { groupIds: null, dateFrom: null, unknown: ['giới hạn truy cập hỏng'] };
  }
  return evaluate(tree, backup);
}

function evaluate(node: Condition, backup: CourseBackup): Audience {
  if (Array.isArray(node.c)) {
    const parts = node.c.map((c) => evaluate(c, backup));
    const unknown = parts.flatMap((p) => p.unknown);
    if (node.op === '!&' || node.op === '!|') {
      const hasGroup = parts.some((p) => p.groupIds);
      return {
        groupIds: null,
        dateFrom: null,
        unknown: hasGroup ? [...unknown, 'điều kiện "không thuộc nhóm"'] : unknown,
      };
    }
    if (node.op === '|') {
      const all = parts.every((p) => p.groupIds);
      const dates = parts.map((p) => p.dateFrom).filter((d): d is number => d !== null);
      return {
        groupIds: all ? [...new Set(parts.flatMap((p) => p.groupIds ?? []))] : null,
        dateFrom: dates.length === parts.length ? Math.min(...dates) : null,
        unknown,
      };
    }
    const sets = parts.map((p) => p.groupIds).filter((g): g is number[] => g !== null);
    const groupIds = sets.length ? sets.reduce((acc, s) => acc.filter((x) => s.includes(x))) : null;
    const dates = parts.map((p) => p.dateFrom).filter((d): d is number => d !== null);
    return { groupIds, dateFrom: dates.length ? Math.max(...dates) : null, unknown };
  }
  if (node.type === 'group') {
    return {
      groupIds: node.id ? [node.id] : backup.groups.map((g) => g.id),
      dateFrom: null,
      unknown: [],
    };
  }
  if (node.type === 'grouping') {
    const grouping = backup.groupings.find((g) => g.id === node.id);
    return { groupIds: grouping?.groupIds ?? [], dateFrom: null, unknown: [] };
  }
  if (node.type === 'date') {
    return { groupIds: null, dateFrom: node.d === '>=' && node.t ? node.t : null, unknown: [] };
  }
  return { groupIds: null, dateFrom: null, unknown: [`điều kiện "${node.type ?? '?'}"`] };
}

/** Mục tên "… nhóm 1" mà không giới hạn truy cập → đoán nhóm theo tên (báo cáo để kiểm lại). */
export function guessGroupFromSection(
  sectionName: string,
  groups: readonly GroupInfo[],
): number | null {
  const m = /(?:nhom|group)\s*(\d+)\b/.exec(normalizeName(sectionName));
  if (!m) return null;
  const n = m[1];
  const hits = groups.filter((g) => {
    const name = normalizeName(g.name);
    return /(?:nhom|group)/.test(name) && new RegExp(`(?:^|\\D)${n}$`).test(name);
  });
  return hits.length === 1 ? (hits[0]?.id ?? null) : null;
}

export function buildGroups(backup: CourseBackup, checks: CheckList): GroupInfo[] {
  const used = new Set<string>();
  return backup.groups.map((g) => {
    const { key, changed } = uniqueKey(used, groupKeyOf(g.name, g.idNumber), '', g.id, 100);
    if (changed)
      checks.add('WARN', 'DUPLICATE_KEY', 'Tên trùng nhau — đã thêm id Moodle vào mã', [
        `Nhóm "${g.name}"`,
      ]);
    return { id: g.id, key, name: g.name };
  });
}

export function buildSessions(
  backup: CourseBackup,
  groups: readonly GroupInfo[],
  checks: CheckList,
): SessionInfo[] {
  const used = new Set<string>();
  return backup.sessions.map((s) => {
    const group = groups.find((g) => g.id === s.groupId);
    const { key, changed } = uniqueKey(
      used,
      sessionKeyOf(s.start, group?.key ?? null),
      '',
      s.id,
      100,
    );
    if (changed)
      checks.add('WARN', 'DUPLICATE_KEY', 'Tên trùng nhau — đã thêm id Moodle vào mã', [
        `Buổi ${vnIso(s.start)}`,
      ]);
    return {
      id: s.id,
      key,
      start: s.start,
      end: s.start + s.durationSeconds,
      earlySeconds: s.earlySeconds,
      groupId: s.groupId,
    };
  });
}

/** Lần đầu mỗi hoạt động xuất hiện trong nhật ký (sinh viên xem / làm) và lúc tạo (nếu nhật ký có). */
export function moduleTimeline(events: readonly LogEvent[]) {
  const firstUse = new Map<number, number>();
  const created = new Map<number, number>();
  for (const e of events) {
    if (e.cmid === null) continue;
    if (e.kind === 'module_created') created.set(e.cmid, e.t);
    else if (!firstUse.has(e.cmid)) firstUse.set(e.cmid, e.t);
  }
  return { firstUse, created };
}

export interface StructureContext {
  backup: CourseBackup;
  groups: GroupInfo[];
  checks: CheckList;
  timeline: ReturnType<typeof moduleTimeline>;
  guessGroups: boolean;
}

export function isVisible(module: BackupModule, backup: CourseBackup): boolean {
  const section = backup.sections.find((s) => s.id === module.sectionId);
  return module.visible && (section?.visible ?? true);
}

/** Áp dụng cho ai của 1 hoạt động = giới hạn của mục ∩ của hoạt động (+ đoán theo tên mục). */
export function moduleAudience(module: BackupModule, ctx: StructureContext): Audience {
  const section = ctx.backup.sections.find((s) => s.id === module.sectionId);
  const a = audienceOf(section?.availability ?? '', ctx.backup);
  const b = audienceOf(module.availability, ctx.backup);
  const sets = [a.groupIds, b.groupIds].filter((g): g is number[] => g !== null);
  let groupIds = sets.length ? sets.reduce((acc, s) => acc.filter((x) => s.includes(x))) : null;
  const unknown = [...a.unknown, ...b.unknown];
  if (unknown.length) {
    ctx.checks.add(
      'WARN',
      'AVAILABILITY_UNKNOWN',
      'Giới hạn truy cập có điều kiện lệnh ghép không hiểu — coi như áp dụng cho cả lớp',
      [`${module.name}: ${unknown.join(', ')}`],
    );
  }
  if (!groupIds && ctx.guessGroups && section?.name) {
    const guessed = guessGroupFromSection(section.name, ctx.groups);
    if (guessed !== null) {
      groupIds = [guessed];
      const g = ctx.groups.find((x) => x.id === guessed);
      ctx.checks.add(
        'WARN',
        'GROUP_GUESSED_FROM_SECTION',
        'Mục có tên nhóm nhưng không đặt giới hạn truy cập — đoán áp dụng cho nhóm theo tên mục (hỏi lại giảng viên; tắt bằng --khong-doan-nhom)',
        [`${module.name} (mục "${section.name}") → ${g?.name ?? guessed}`],
      );
    }
  }
  const dates = [a.dateFrom, b.dateFrom].filter((d): d is number => d !== null);
  return { groupIds, dateFrom: dates.length ? Math.max(...dates) : null, unknown };
}

const audienceKeys = (groupIds: number[] | null, groups: readonly GroupInfo[]) =>
  (groupIds ?? [])
    .map((id) => groups.find((g) => g.id === id)?.key)
    .filter((k): k is string => !!k);

export const formatAudience = (groupIds: number[] | null, groups: readonly GroupInfo[]) =>
  audienceKeys(groupIds, groups)
    .map((k) => `nhom:${k}`)
    .join(';');

export function buildActivities(ctx: StructureContext): ActivityInfo[] {
  const used = new Set<string>();
  const out: ActivityInfo[] = [];
  for (const m of ctx.backup.modules) {
    if (m.type !== 'assign' && m.type !== 'quiz') continue;
    if (!isVisible(m, ctx.backup)) {
      ctx.checks.add(
        'INFO',
        'HIDDEN_SKIPPED',
        'Hoạt động / tài liệu đang ẩn với sinh viên — không đưa vào bộ dữ liệu',
        [m.name],
      );
      continue;
    }
    const type = m.type === 'quiz' ? 'QUIZ' : 'ASSIGNMENT';
    const audience = moduleAudience(m, ctx);
    const base = activityKeyOf(type, m.name, m.due, m.idNumber);
    const { key, changed } = uniqueKey(
      used,
      base,
      audienceKeys(audience.groupIds, ctx.groups).join('+'),
      m.cmid,
      100,
    );
    if (changed)
      ctx.checks.add('WARN', 'DUPLICATE_KEY', 'Tên trùng nhau — đã thêm nhóm / id Moodle vào mã', [
        `Bài "${m.name}" → ${key}`,
      ]);
    if (!m.due)
      ctx.checks.add(
        'WARN',
        'ACTIVITY_NO_DUE',
        'Bài không đặt hạn nộp (không bao giờ tính "đến hạn")',
        [m.name],
      );
    const item = ctx.backup.gradeItems.find(
      (g) => g.itemType === 'mod' && g.itemModule === m.type && g.itemInstance === m.instanceId,
    );
    out.push({
      cmid: m.cmid,
      key,
      type,
      module: m,
      groupIds: audience.groupIds,
      gradeItemId: item?.id ?? null,
      maxScore: item?.maxGrade || m.maxGrade || null,
    });
  }
  return out;
}

/**
 * Lúc thêm hoạt động: sao lưu (`added`); muộn hơn ngày mở / hạn / lần dùng đầu (khóa khôi phục lại từ
 * sao lưu khác?) → lúc "đã tạo" trong nhật ký; vẫn vô lý → không biết (null). Muộn hơn GIỜ mở là chuyện
 * thường: Moodle tự điền "Cho phép bài nộp từ" = 00:00 ngày tạo bài, nên sao lưu chỉ so theo ngày, còn
 * nhật ký (ghi đúng lúc bấm tạo) thì không so với giờ mở.
 */
export function plausibleAdded(m: BackupModule, ctx: StructureContext): number | null {
  const limits = [m.due, ctx.timeline.firstUse.get(m.cmid) ?? 0].filter((x) => x > 0);
  const ok = (t: number | undefined) => !!t && limits.every((x) => t <= x);
  if (ok(m.added) && (!m.opens || vnDate(m.added) <= vnDate(m.opens))) return m.added;
  const created = ctx.timeline.created.get(m.cmid);
  if (ok(created)) return created ?? null;
  ctx.checks.add(
    'WARN',
    'ADDED_IMPLAUSIBLE',
    'Lúc thêm vào khóa trong sao lưu muộn hơn ngày mở / hạn / lần dùng đầu và nhật ký không có lúc tạo hợp lý — để trống "thêm lúc"; tài liệu lấy lần mở đầu tiên',
    [m.name],
  );
  return null;
}

export function buildResources(ctx: StructureContext): ResourceInfo[] {
  const used = new Set<string>();
  const out: ResourceInfo[] = [];
  for (const m of ctx.backup.modules) {
    const type = RESOURCE_TYPES[m.type];
    if (!type) continue;
    if (!isVisible(m, ctx.backup)) {
      ctx.checks.add(
        'INFO',
        'HIDDEN_SKIPPED',
        'Hoạt động / tài liệu đang ẩn với sinh viên — không đưa vào bộ dữ liệu',
        [m.name],
      );
      continue;
    }
    const audience = moduleAudience(m, ctx);
    const extra = audienceKeys(audience.groupIds, ctx.groups).join('+');
    const { key, changed } = uniqueKey(
      used,
      resourceKeyOf(type, m.name, m.idNumber),
      extra,
      m.cmid,
      150,
    );
    if (changed)
      ctx.checks.add('WARN', 'DUPLICATE_KEY', 'Tên trùng nhau — đã thêm nhóm / id Moodle vào mã', [
        `Tài liệu "${m.name}" → ${key}`,
      ]);
    out.push({ cmid: m.cmid, key, type, module: m, audience });
  }
  return out;
}
