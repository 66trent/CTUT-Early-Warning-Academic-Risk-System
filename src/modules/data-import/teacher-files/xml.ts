/**
 * Bộ đọc XML tối giản cho file do máy sinh (XML trong sao lưu `.mbz`, `content.xml` của `.ods`):
 * phần tử, thuộc tính, văn bản, thực thể, CDATA, chú thích. Không xử lý DTD (không cần — và tránh
 * tấn công thực thể ngoài). Hàm thuần.
 */

export interface XmlNode {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (whole, body: string) => {
    if (body.startsWith('#x')) return String.fromCodePoint(parseInt(body.slice(2), 16));
    if (body.startsWith('#')) return String.fromCodePoint(Number(body.slice(1)));
    return ENTITIES[body] ?? whole;
  });
}

function parseAttrs(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const m of source.matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
    attrs[m[1] ?? ''] = decodeEntities(m[3] ?? m[4] ?? '');
  }
  return attrs;
}

/** Ném lỗi khi XML hỏng (thẻ không đóng, thẻ đóng sai). */
export function parseXml(source: string): XmlNode {
  const root: XmlNode = { name: '#root', attrs: {}, children: [], text: '' };
  const stack: XmlNode[] = [root];
  const top = () => stack[stack.length - 1] ?? root;
  const find = (token: string, from: number) => {
    const at = source.indexOf(token, from);
    if (at === -1) throw new Error(`XML hỏng: thiếu "${token}"`);
    return at;
  };
  let i = 0;
  while (i < source.length) {
    const lt = source.indexOf('<', i);
    const textEnd = lt === -1 ? source.length : lt;
    if (textEnd > i) top().text += decodeEntities(source.slice(i, textEnd));
    if (lt === -1) break;
    if (source.startsWith('<!--', lt)) {
      i = find('-->', lt) + 3;
    } else if (source.startsWith('<![CDATA[', lt)) {
      const end = find(']]>', lt);
      top().text += source.slice(lt + 9, end);
      i = end + 3;
    } else if (source.startsWith('<?', lt) || source.startsWith('<!', lt)) {
      i = find('>', lt) + 1;
    } else {
      const gt = find('>', lt);
      const body = source.slice(lt + 1, gt);
      if (body.startsWith('/')) {
        const closed = stack.pop();
        if (!closed || closed.name !== body.slice(1).trim()) {
          throw new Error(`XML hỏng: thẻ đóng </${body.slice(1)}> không khớp`);
        }
      } else {
        const selfClosing = body.endsWith('/');
        const inner = selfClosing ? body.slice(0, -1) : body;
        const name = /^[\w:.-]+/.exec(inner)?.[0] ?? '';
        const node: XmlNode = {
          name,
          attrs: parseAttrs(inner.slice(name.length)),
          children: [],
          text: '',
        };
        top().children.push(node);
        if (!selfClosing) stack.push(node);
      }
      i = gt + 1;
    }
  }
  if (stack.length !== 1) throw new Error('XML hỏng: còn thẻ chưa đóng');
  const first = root.children[0];
  if (!first) throw new Error('XML rỗng');
  return first;
}

/** Phần tử con đầu tiên tên `name`. */
export const child = (node: XmlNode | undefined, name: string): XmlNode | undefined =>
  node?.children.find((c) => c.name === name);

/** Mọi phần tử con tên `name`. */
export const childrenOf = (node: XmlNode | undefined, name: string): XmlNode[] =>
  node?.children.filter((c) => c.name === name) ?? [];

/** Mọi phần tử con cháu tên `name` (theo thứ tự tài liệu). */
export function descendants(node: XmlNode | undefined, name: string): XmlNode[] {
  const out: XmlNode[] = [];
  const walk = (n: XmlNode) => {
    for (const c of n.children) {
      if (c.name === name) out.push(c);
      walk(c);
    }
  };
  if (node) walk(node);
  return out;
}

/** Văn bản của phần tử con; `$@NULL@$` (NULL của sao lưu Moodle) → chuỗi rỗng. */
export function textOf(node: XmlNode | undefined, name: string): string {
  const value = (child(node, name)?.text ?? '').trim();
  return value === '$@NULL@$' ? '' : value;
}

/** Số nguyên của phần tử con; trống / NULL → 0. */
export function intOf(node: XmlNode | undefined, name: string): number {
  const value = Number(textOf(node, name));
  return Number.isFinite(value) ? value : 0;
}
