import { Column, Entity, PrimaryColumn } from 'typeorm';
import { type MoodleConnectionStatus } from '../enums';

export const MOODLE_CONNECTION_ID = 1;

/**
 * Trạng thái kết nối Moodle ở lần gọi gần nhất (Phase 18b — docs/rules/12): đúng 1 dòng. Dùng để báo
 * chuông Admin 1 lần / đợt sự cố và hiện "mất kết nối từ lúc nào".
 */
@Entity('moodle_connection_state')
export class MoodleConnectionState {
  @PrimaryColumn({ type: 'int' })
  id!: number;

  @Column({ type: 'varchar', length: 10 })
  status!: MoodleConnectionStatus;

  /** Bắt đầu trạng thái hiện tại. */
  @Column({ type: 'timestamptz' })
  since!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  lastOkAt!: Date | null;

  /** Lời nhắn dễ hiểu cho Admin — không chứa token. */
  @Column({ type: 'text', nullable: true })
  lastError!: string | null;

  /** Địa chỉ mở được bằng trình duyệt (Moodle tự khai). */
  @Column({ type: 'varchar', length: 255, nullable: true })
  siteUrl!: string | null;
}
