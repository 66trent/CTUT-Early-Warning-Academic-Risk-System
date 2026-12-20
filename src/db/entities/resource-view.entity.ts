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
import { LearningResource } from './learning-resource.entity';

/**
 * Lượt mở ĐẦU TIÊN 1 tài liệu của 1 sinh viên (bản 3 — docs/rules/10). Số lần mở cả kỳ là dữ
 * liệu tương lai, không lưu.
 */
@Entity('resource_views')
@Index(['enrollmentId', 'resourceId'], { unique: true })
@Index(['resourceId'])
@Index(['importBatchId'])
export class ResourceView {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  enrollmentId!: string;

  @Column({ type: 'uuid' })
  resourceId!: string;

  @Column({ type: 'timestamptz' })
  firstViewedAt!: Date;

  /** Lô cập nhật gần nhất. */
  @Column({ type: 'uuid' })
  importBatchId!: string;

  @ManyToOne(() => Enrollment, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'enrollment_id' })
  enrollment?: Relation<Enrollment>;

  @ManyToOne(() => LearningResource, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'resource_id' })
  resource?: Relation<LearningResource>;

  @ManyToOne(() => ImportBatch, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'import_batch_id' })
  importBatch?: Relation<ImportBatch>;
}
