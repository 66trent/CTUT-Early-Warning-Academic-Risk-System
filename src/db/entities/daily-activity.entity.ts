import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Enrollment } from './enrollment.entity';
import { ImportBatch } from './import-batch.entity';

/**
 * Tổng hợp nhật ký khóa của 1 sinh viên trong 1 ngày giờ Việt Nam (bản 3 — docs/rules/10). Chỉ
 * ngày có ≥ 1 sự kiện; KHÔNG lưu từng dòng nhật ký.
 */
@Entity('daily_activities')
@Index(['enrollmentId', 'activityDate'], { unique: true })
@Index(['importBatchId'])
export class DailyActivity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  enrollmentId!: string;

  /** `YYYY-MM-DD` giờ Việt Nam. */
  @Column({ type: 'date' })
  activityDate!: string;

  /** Thao tác học (tài liệu / đường dẫn, trắc nghiệm, nộp bài, diễn đàn — docs/rules/08). */
  @Column({ type: 'int' })
  learningActions!: number;

  /** Xem trang khóa — KHÔNG phải thao tác học. */
  @Column({ type: 'int' })
  courseViews!: number;

  @Column({ type: 'int' })
  attendanceActions!: number;

  /** Mọi sự kiện của em trong khóa (đáp án Đ3). */
  @Column({ type: 'int' })
  totalEvents!: number;

  /** Thao tác học đầu / cuối trong ngày — ENG-01 so với giờ bắt đầu buổi cùng ngày. */
  @Column({ type: 'timestamptz', nullable: true })
  firstLearningAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastLearningAt!: Date | null;

  /** Lô cập nhật gần nhất. */
  @Column({ type: 'uuid' })
  importBatchId!: string;

  @ManyToOne(() => Enrollment, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'enrollment_id' })
  enrollment?: Relation<Enrollment>;

  @ManyToOne(() => ImportBatch, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'import_batch_id' })
  importBatch?: Relation<ImportBatch>;
}
