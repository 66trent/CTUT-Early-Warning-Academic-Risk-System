import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { AttendanceMark } from '../enums';
import { ClassSession } from './class-session.entity';
import { Enrollment } from './enrollment.entity';
import { ImportBatch } from './import-batch.entity';

/**
 * Trạng thái điểm danh của 1 sinh viên ở 1 buổi (bản 3 — docs/rules/10). Ô trống trong file
 * điểm danh = không biết → KHÔNG có dòng. KHÔNG lưu IP (chỉ cờ `offCampus`).
 */
@Entity('session_attendances')
@Index(['enrollmentId', 'sessionId'], { unique: true })
@Index(['sessionId'])
@Index(['importBatchId'])
export class SessionAttendance {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  enrollmentId!: string;

  @Column({ type: 'uuid' })
  sessionId!: string;

  /** Ghép từ ký hiệu gốc qua `AttendanceStatusMap` đã xác nhận. */
  @Column({ type: 'enum', enum: AttendanceMark, enumName: 'attendance_mark' })
  mark!: AttendanceMark;

  /** Ký hiệu gốc trong file / Moodle. */
  @Column({ type: 'varchar', length: 10 })
  rawAcronym!: string;

  /** Lúc ghi / sửa gần nhất nếu nguồn có. */
  @Column({ type: 'timestamptz', nullable: true })
  recordedAt!: Date | null;

  /** Sinh viên tự bấm (nhật ký). */
  @Column({ type: 'boolean', nullable: true })
  selfMarked!: boolean | null;

  /** Tự bấm từ ngoài mạng trường — chỉ cờ kiểm tra chất lượng, KHÔNG phạt. */
  @Column({ type: 'boolean', nullable: true })
  offCampus!: boolean | null;

  /** Lô cập nhật gần nhất. */
  @Column({ type: 'uuid' })
  importBatchId!: string;

  @ManyToOne(() => Enrollment, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'enrollment_id' })
  enrollment?: Relation<Enrollment>;

  @ManyToOne(() => ClassSession, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'session_id' })
  session?: Relation<ClassSession>;

  @ManyToOne(() => ImportBatch, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'import_batch_id' })
  importBatch?: Relation<ImportBatch>;
}
