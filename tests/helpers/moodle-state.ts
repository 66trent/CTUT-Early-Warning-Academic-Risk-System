import { type DataSource } from 'typeorm';
import { MoodleConnectionState } from '@/db/entities/moodle-connection-state.entity';

/** Trạng thái kết nối Moodle là dữ liệu chung (không theo học kỳ) → test giữ lại rồi trả như cũ. */
export async function keepMoodleState(ds: DataSource): Promise<() => Promise<void>> {
  const states = await ds.getRepository(MoodleConnectionState).find();
  const bells = await ds.query<{ id: string }[]>(
    `SELECT id FROM update_notifications WHERE kind IN ('MOODLE_DOWN', 'MOODLE_UP')`,
  );
  return async () => {
    await ds.query(`DELETE FROM moodle_connection_state`);
    if (states.length > 0) await ds.getRepository(MoodleConnectionState).insert(states);
    await ds.query(
      `DELETE FROM update_notifications WHERE kind IN ('MOODLE_DOWN', 'MOODLE_UP') AND NOT id = ANY($1::uuid[])`,
      [bells.map((b) => b.id)],
    );
  };
}
