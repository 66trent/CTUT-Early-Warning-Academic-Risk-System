/**
 * npm run demo:load — nhập bộ dữ liệu docs/du-lieu/HK2_2025 qua ĐÚNG quy trình nhập 2 bước (MinIO +
 * hàng đợi thật; worker xử lý): danh sách sinh viên, rồi mỗi lớp học phần 1 đợt nhập
 * `COURSE_DATASET` (14 file). Ký hiệu điểm danh tự xác nhận khi đoán được, như lệnh chạy lại.
 * Chỉ khi DEMO_MODE=true. `--khoa=010100089102,…` chỉ nạp các lớp học phần đó (không nạp lại
 * danh sách sinh viên).
 */
import 'dotenv/config';
import { readdirSync, readFileSync } from 'node:fs';
import { closeDataSource, getDataSource } from '../src/db/data-source';
import { ImportBatch } from '../src/db/entities/import-batch.entity';
import { ImportBatchStatus } from '../src/db/enums';
import { SEED_ADMIN_USER_ID } from '../src/db/seeds/base-seed';
import { DEMO_CURRENT_TERM_ID } from '../src/db/seeds/demo-seed';
import { getEnv } from '../src/lib/env';
import { logger } from '../src/lib/logger';
import { resolveStatusMaps } from '../src/modules/data-import/replay/status-map';
import {
  confirmStatusMaps,
  listBatchStatusMaps,
} from '../src/modules/data-import/services/attendance-status-map.service';
import {
  confirmImportBatch,
  createImportBatch,
} from '../src/modules/data-import/services/import-batch.service';

const DIR = `docs/du-lieu/${DEMO_CURRENT_TERM_ID}`;

interface Load {
  label: string;
  dataType: 'STUDENT' | 'COURSE_DATASET';
  termId: string | null;
  files: { fileName: string; data: Buffer }[];
}

function loads(only: string[] | undefined): Load[] {
  const sections = readdirSync(`${DIR}/bo-du-lieu`).sort();
  const unknown = only?.filter((s) => !sections.includes(s)) ?? [];
  if (unknown.length > 0) throw new Error(`Không có lớp học phần ${unknown.join(', ')} ở ${DIR}.`);
  const students: Load = {
    label: 'danh sách sinh viên',
    dataType: 'STUDENT',
    termId: null,
    files: [{ fileName: 'sinh-vien.csv', data: readFileSync(`${DIR}/sinh-vien.csv`) }],
  };
  const courses = sections
    .filter((s) => !only || only.includes(s))
    .map((section): Load => ({
      label: `lớp học phần ${section}`,
      dataType: 'COURSE_DATASET',
      termId: DEMO_CURRENT_TERM_ID,
      files: readdirSync(`${DIR}/bo-du-lieu/${section}`)
        .filter((f) => f.endsWith('.csv'))
        .sort()
        .map((f) => ({
          fileName: f,
          data: readFileSync(`${DIR}/bo-du-lieu/${section}/${f}`),
        })),
    }));
  return only ? courses : [students, ...courses];
}

/** Chờ worker xử lý đợt nhập tới trạng thái mong muốn (tối đa 2 phút). */
async function waitFor(batchId: string, done: (b: ImportBatch) => boolean): Promise<ImportBatch> {
  const repo = (await getDataSource()).getRepository(ImportBatch);
  for (let i = 0; i < 240; i += 1) {
    const batch = await repo.findOneByOrFail({ id: batchId });
    if (done(batch)) return batch;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Đợt nhập ${batchId} chưa xong sau 2 phút — worker có đang chạy không?`);
}

async function loadOne({ label, dataType, termId, files }: Load): Promise<void> {
  const { batchId } = await createImportBatch(
    { dataType, termId, parentBatchId: null, files },
    SEED_ADMIN_USER_ID,
  );
  const staged = await waitFor(
    batchId,
    (b) => b.status !== ImportBatchStatus.UPLOADING && b.status !== ImportBatchStatus.VALIDATING,
  );
  if (staged.status !== ImportBatchStatus.STAGED) {
    throw new Error(`${label}: ${staged.errorMessage ?? staged.status}`);
  }
  if (dataType === 'COURSE_DATASET') {
    const { entries, unresolved } = resolveStatusMaps(await listBatchStatusMaps(staged), []);
    if (unresolved.length > 0) {
      throw new Error(
        `${label}: ký hiệu điểm danh chưa đoán được — ${unresolved.map((u) => u.acronym).join(', ')}`,
      );
    }
    if (entries.length > 0) await confirmStatusMaps(batchId, entries, SEED_ADMIN_USER_ID);
  }
  await confirmImportBatch(batchId, SEED_ADMIN_USER_ID);
  const loaded = await waitFor(
    batchId,
    (b) => b.status !== ImportBatchStatus.STAGED && b.status !== ImportBatchStatus.LOADED,
  );
  if (loaded.status !== ImportBatchStatus.RECONCILED) {
    throw new Error(`${label}: ${loaded.errorMessage ?? loaded.status}`);
  }
  process.stdout.write(
    `demo:load — ${label}: ${loaded.successRows} dòng, ${loaded.errorRows} lỗi\n`,
  );
}

async function main(): Promise<void> {
  if (!getEnv().DEMO_MODE) throw new Error('demo:load chỉ chạy khi DEMO_MODE=true.');
  const only = process.argv
    .find((a) => a.startsWith('--khoa='))
    ?.slice('--khoa='.length)
    .split(',');
  for (const load of loads(only)) await loadOne(load);
}

main()
  .catch((error: unknown) => {
    logger.error({ err: error instanceof Error ? error.message : error }, 'demo:load lỗi');
    process.exitCode = 1;
  })
  .finally(() => void closeDataSource().then(() => process.exit()));
