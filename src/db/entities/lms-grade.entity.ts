import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { type LmsGradeSource } from '../enums';
import { Enrollment } from './enrollment.entity';
import { ImportBatch } from './import-batch.entity';
import { LmsActivity } from './lms-activity.entity';

/**
 * Điểm 1 bài của 1 sinh viên (bản 3 — docs/rules/10). Ô trống / "-" trong sổ điểm = chưa có
 * điểm → KHÔNG có dòng. Chỉ dùng khi biết lúc có điểm `gradedAt ≤ asOf` (docs/rules/08).
 */
@Entity('lms_grades')
@Check('CHK_lms_grades_score', '"score" >= 0 AND ("max_score" IS NULL OR "score" <= "max_score")')
@Index(['enrollmentId', 'activityId'], { unique: true })
@Index(['activityId'])
@Index(['importBatchId'])
export class LmsGrade {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  enrollmentId!: string;

  @Column({ type: 'uuid' })
  activityId!: string;

  @Column({ type: 'double precision' })
  score!: number;

  /** NULL → lấy `LmsActivity.maxScore`. */
  @Column({ type: 'double precision', nullable: true })
  maxScore!: number | null;

  /** Nộp bài: lúc chấm (nhật ký); trắc nghiệm: lúc nộp lượt cuối của em. */
  @Column({ type: 'timestamptz', nullable: true })
  gradedAt!: Date | null;

  @Column({ type: 'varchar', length: 20 })
  source!: LmsGradeSource;

  /** Lô cập nhật gần nhất. */
  @Column({ type: 'uuid' })
  importBatchId!: string;

  @ManyToOne(() => Enrollment, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'enrollment_id' })
  enrollment?: Relation<Enrollment>;

  @ManyToOne(() => LmsActivity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'activity_id' })
  activity?: Relation<LmsActivity>;

  @ManyToOne(() => ImportBatch, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'import_batch_id' })
  importBatch?: Relation<ImportBatch>;
}
