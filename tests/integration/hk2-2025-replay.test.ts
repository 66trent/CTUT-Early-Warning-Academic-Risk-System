import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type DataSource } from 'typeorm';
import { closeDataSource, getDataSource } from '@/db/data-source';
import { EvaluationRun } from '@/db/entities/evaluation-run.entity';
import { Term } from '@/db/entities/term.entity';
import { readDatasetFolders } from '@/modules/data-import/replay/dataset-folder';
import { resetReplayTerm } from '@/modules/data-import/services/replay-reset.service';
import { runReplayWeek } from '@/modules/data-import/services/replay.service';
import { type DatasetTables } from '@/modules/data-import/teacher-files/dataset-files';
import {
  cleanupHk2,
  expectedTriggers,
  HK2_DIR,
  setupHk2,
  storedTriggers,
  toTestCodes,
} from '../helpers/hk2-2025';
import { noEnqueue, useMemoryStorage } from '../helpers/import-helpers';

/**
 * Chạy lại HK2_2025 theo từng tuần (đường của `npm run chay-lai`): mỗi tuần chỉ nhập phần dữ liệu đã
 * phát sinh. Kết quả từng tuần phải bằng `ket-qua-mong-doi.json`, tức là bằng cách nhập đủ rồi đánh
 * giá ở mốc cũ (`hk2-2025-acceptance.test.ts`): không dùng dữ liệu tương lai.
 */
let ds: DataSource;
const TERM = 'TSTCL2_25';
const SECTION = '010100089102';
const WEEKS = 19;
let tables: DatasetTables;

beforeAll(async () => {
  ds = await getDataSource();
  useMemoryStorage();
  await setupHk2(ds, { termId: TERM, isReplay: true });
  const raw = await readDatasetFolders([`${HK2_DIR}/bo-du-lieu/${SECTION}`]);
  tables = JSON.parse(toTestCodes(JSON.stringify(raw.tables))) as DatasetTables;
}, 60_000);

afterAll(async () => {
  if (await ds.getRepository(Term).existsBy({ termId: TERM })) await resetReplayTerm(TERM);
  await cleanupHk2(ds);
  await closeDataSource();
}, 60_000);

describe('Chạy lại HK2_2025, lớp học phần Hệ điều hành', () => {
  it('tuần 1 → 19: mỗi tuần đúng và đủ mọi dấu hiệu', async () => {
    for (let week = 1; week <= WEEKS; week += 1) {
      await runReplayWeek({ termId: TERM, week, tables, notify: noEnqueue });
      const run = await ds
        .getRepository(EvaluationRun)
        .findOneByOrFail({ termId: TERM, replayWeek: week });
      expect(await storedTriggers(ds, run.id), `tuần ${week}`).toEqual(
        expectedTriggers(week, { section: SECTION }),
      );
    }
  }, 180_000);
});
