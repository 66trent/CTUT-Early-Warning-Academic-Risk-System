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
import { Enrollment } from './enrollment.entity';
import { ImportBatch } from './import-batch.entity';
import { LmsActivity } from './lms-activity.entity';
import { SectionGroup } from './section-group.entity';

/**
 * Hạn riêng theo nhóm / gia hạn cá nhân của 1 bài (bản 3 — docs/rules/10). Thứ tự áp dụng:
 * cá nhân > nhóm của em > hạn chung. Chỉ dùng khi `setAt ≤ asOf` (NULL = coi như đặt trước hạn chung).
 */
@Entity('lms_due_overrides')
@Check('CHK_lms_due_overrides_target', '("group_id" IS NULL) <> ("enrollment_id" IS NULL)')
@Index(['activityId', 'groupId'], { unique: true })
@Index(['activityId', 'enrollmentId'], { unique: true })
@Index(['enrollmentId'])
@Index(['importBatchId'])
export class LmsDueOverride {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  activityId!: string;

  @Column({ type: 'uuid', nullable: true })
  groupId!: string | null;

  @Column({ type: 'uuid', nullable: true })
  enrollmentId!: string | null;

  @Column({ type: 'timestamptz' })
  dueAt!: Date;

  /** Lúc cấp gia hạn / đặt hạn riêng (nhật ký). */
  @Column({ type: 'timestamptz', nullable: true })
  setAt!: Date | null;

  /** Lô cập nhật gần nhất. */
  @Column({ type: 'uuid' })
  importBatchId!: string;

  @ManyToOne(() => LmsActivity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'activity_id' })
  activity?: Relation<LmsActivity>;

  @ManyToOne(() => SectionGroup, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'group_id' })
  group?: Relation<SectionGroup>;

  @ManyToOne(() => Enrollment, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'enrollment_id' })
  enrollment?: Relation<Enrollment>;

  @ManyToOne(() => ImportBatch, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'import_batch_id' })
  importBatch?: Relation<ImportBatch>;
}
