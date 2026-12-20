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
import { LearningResource } from './learning-resource.entity';
import { LmsActivity } from './lms-activity.entity';
import { SectionGroup } from './section-group.entity';

/**
 * Bài / tài liệu áp dụng cho ai (bản 3 — docs/rules/10). Không có dòng = cả lớp học phần; có =
 * chỉ nhóm / sinh viên được liệt kê (`restricted = true` ở bài / tài liệu). Buổi học dùng
 * `ClassSession.groupId`, không dùng bảng này.
 */
@Entity('content_audiences')
@Check(
  'CHK_content_audiences_target',
  '("activity_id" IS NULL) <> ("resource_id" IS NULL) AND ("group_id" IS NULL) <> ("enrollment_id" IS NULL)',
)
@Index(['activityId', 'groupId'], { unique: true })
@Index(['activityId', 'enrollmentId'], { unique: true })
@Index(['resourceId', 'groupId'], { unique: true })
@Index(['resourceId', 'enrollmentId'], { unique: true })
@Index(['importBatchId'])
export class ContentAudience {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', nullable: true })
  activityId!: string | null;

  @Column({ type: 'uuid', nullable: true })
  resourceId!: string | null;

  @Column({ type: 'uuid', nullable: true })
  groupId!: string | null;

  @Column({ type: 'uuid', nullable: true })
  enrollmentId!: string | null;

  @Column({ type: 'uuid' })
  importBatchId!: string;

  @ManyToOne(() => LmsActivity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'activity_id' })
  activity?: Relation<LmsActivity>;

  @ManyToOne(() => LearningResource, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'resource_id' })
  resource?: Relation<LearningResource>;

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
