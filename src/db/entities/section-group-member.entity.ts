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
import { SectionGroup } from './section-group.entity';

/** Sinh viên thuộc 1 nhóm của lớp học phần (bản 3 — docs/rules/10). 1 em có thể ở nhiều nhóm. */
@Entity('section_group_members')
@Index(['groupId', 'enrollmentId'], { unique: true })
@Index(['enrollmentId'])
@Index(['importBatchId'])
export class SectionGroupMember {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  groupId!: string;

  @Column({ type: 'uuid' })
  enrollmentId!: string;

  @Column({ type: 'uuid' })
  importBatchId!: string;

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
