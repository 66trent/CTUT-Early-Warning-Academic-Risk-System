/**
 * Đọc sao lưu khóa học Moodle `.mbz` KHÔNG cần khôi phục vào Moodle (docs/rules/12): `.mbz` là
 * tar nén gzip (mặc định) hoặc zip (khi bật "dùng zip"). Chỉ giữ các file XML cần đọc; file đính
 * kèm (bài giảng, video…) bị bỏ qua khi đọc dòng — sao lưu lớn cũng không nạp hết vào bộ nhớ.
 */
import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { createGunzip } from 'node:zlib';
import JSZip from 'jszip';

/** Trần 1 file XML giữ lại / tổng — chặn file bất thường (zip bomb). */
const MAX_ENTRY_BYTES = 64 * 1024 * 1024;
const MAX_TOTAL_BYTES = 256 * 1024 * 1024;
const BLOCK = 512;

export type EntryFilter = (path: string) => boolean;

/** Sao lưu chỉ cần XML: `moodle_backup.xml`, `course/…`, `sections/…`, `activities/…`, `groups.xml`, `gradebook.xml`. */
export const backupXmlFilter: EntryFilter = (path) =>
  path.endsWith('.xml') && !path.startsWith('files/');

const cString = (buf: Buffer, start: number, length: number) => {
  const slice = buf.subarray(start, start + length);
  const end = slice.indexOf(0);
  return slice.subarray(0, end === -1 ? slice.length : end).toString('utf8');
};

const octal = (buf: Buffer, start: number, length: number) =>
  parseInt(cString(buf, start, length).trim() || '0', 8);

/** Đường dẫn trong bản ghi PAX (`<len> path=<giá trị>\n`). */
function paxPath(data: Buffer): string | null {
  const m = /(?:^|\n)\d+ path=([^\n]*)\n/.exec(data.toString('utf8'));
  return m?.[1] ?? null;
}

interface TarState {
  type: string;
  path: string;
  remaining: number;
  padding: number;
  keep: Buffer[] | null;
  nextName: string | null;
  done: boolean;
}

/** Tách tar theo từng mảnh dữ liệu đã giải nén. */
class TarReader {
  private pending: Buffer = Buffer.alloc(0);
  private readonly s: TarState = {
    type: '0',
    path: '',
    remaining: 0,
    padding: 0,
    keep: null,
    nextName: null,
    done: false,
  };
  private total = 0;
  readonly entries = new Map<string, string>();

  constructor(private readonly filter: EntryFilter) {}

  push(chunk: Buffer): void {
    this.pending = this.pending.length ? Buffer.concat([this.pending, chunk]) : chunk;
    while (!this.s.done) {
      if (this.s.remaining > 0) {
        if (!this.consumeData()) return;
      } else if (this.s.padding > 0) {
        const n = Math.min(this.s.padding, this.pending.length);
        this.pending = this.pending.subarray(n);
        this.s.padding -= n;
        if (this.s.padding > 0) return;
      } else {
        if (this.pending.length < BLOCK) return;
        this.readHeader(this.pending.subarray(0, BLOCK));
        this.pending = this.pending.subarray(BLOCK);
      }
    }
  }

  private consumeData(): boolean {
    const n = Math.min(this.s.remaining, this.pending.length);
    if (n === 0) return false;
    if (this.s.keep) this.s.keep.push(this.pending.subarray(0, n));
    this.pending = this.pending.subarray(n);
    this.s.remaining -= n;
    if (this.s.remaining === 0) this.finishEntry();
    return true;
  }

  private readHeader(block: Buffer): void {
    if (block.every((b) => b === 0)) {
      this.s.done = true;
      return;
    }
    const size = octal(block, 124, 12);
    const type = String.fromCharCode(block[156] ?? 48);
    const prefix = block.subarray(257, 262).toString() === 'ustar' ? cString(block, 345, 155) : '';
    const name = cString(block, 0, 100);
    this.s.path = this.s.nextName ?? (prefix ? `${prefix}/${name}` : name);
    this.s.nextName = null;
    this.s.type = type;
    this.s.remaining = size;
    this.s.padding = (BLOCK - (size % BLOCK)) % BLOCK;
    const meta = type === 'x' || type === 'L';
    const wanted = meta || ((type === '0' || type === '\0') && this.filter(this.s.path));
    if (wanted && !meta && size > MAX_ENTRY_BYTES) {
      throw new Error(`Sao lưu có file XML quá lớn: ${this.s.path}`);
    }
    this.s.keep = wanted ? [] : null;
    if (size === 0) this.finishEntry();
  }

  private finishEntry(): void {
    const keep = this.s.keep;
    this.s.keep = null;
    if (!keep) return;
    const data = Buffer.concat(keep);
    const type = this.s.type;
    if (type === 'x') {
      this.s.nextName = paxPath(data);
    } else if (type === 'L') {
      this.s.nextName = cString(data, 0, data.length);
    } else {
      this.total += data.length;
      if (this.total > MAX_TOTAL_BYTES) throw new Error('Sao lưu có quá nhiều dữ liệu XML.');
      this.entries.set(this.s.path.replace(/^\.\//, ''), data.toString('utf8'));
    }
  }
}

async function readTarGz(path: string, filter: EntryFilter): Promise<Map<string, string>> {
  const reader = new TarReader(filter);
  const stream = createReadStream(path).pipe(createGunzip());
  for await (const chunk of stream) reader.push(chunk as Buffer);
  return reader.entries;
}

async function readZip(path: string, filter: EntryFilter): Promise<Map<string, string>> {
  const { readFile } = await import('node:fs/promises');
  const zip = await JSZip.loadAsync(await readFile(path));
  const entries = new Map<string, string>();
  let total = 0;
  for (const file of Object.values(zip.files)) {
    if (file.dir || !filter(file.name)) continue;
    const text = await file.async('string');
    total += text.length;
    if (text.length > MAX_ENTRY_BYTES || total > MAX_TOTAL_BYTES) {
      throw new Error('Sao lưu có quá nhiều dữ liệu XML.');
    }
    entries.set(file.name, text);
  }
  return entries;
}

/** Đọc các file cần thiết của `.mbz` (gzip hoặc zip). */
export async function readBackupArchive(
  path: string,
  filter: EntryFilter = backupXmlFilter,
): Promise<Map<string, string>> {
  const handle = await open(path, 'r');
  const magic = Buffer.alloc(2);
  try {
    await handle.read(magic, 0, 2, 0);
  } finally {
    await handle.close();
  }
  if (magic[0] === 0x1f && magic[1] === 0x8b) return readTarGz(path, filter);
  if (magic[0] === 0x50 && magic[1] === 0x4b) return readZip(path, filter);
  throw new Error('File sao lưu không phải .mbz (tar.gz hoặc zip) của Moodle.');
}
