import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Course } from './course.entity';
import { ImportBatch } from './import-batch.entity';
import { Term } from './term.entity';

/**
 * Nhóm trong 1 lớp học phần (bản 3 — docs/rules/10), VD nhóm thực hành. Buổi / bài / tài liệu
 * theo nhóm chỉ áp dụng cho thành viên (`SectionGroupMember`). Thành viên = danh sách nhóm hiện
 * tại của khóa (giới hạn "đổi nhóm giữa kỳ" — docs/rules/08).
 */
@Entity('section_groups')
@Index(['termId', 'sectionCode', 'groupKey'], { unique: true })
@Index(['importBatchId'])
export class SectionGroup {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 10 })
  termId!: string;

  @Column({ type: 'varchar', length: 20 })
  courseId!: string;

  @Column({ type: 'varchar', length: 30 })
  sectionCode!: string;

  /** Mã ổn định (`ma_nhom`): ID number của nhóm, không có thì tên chuẩn hóa — KHÔNG id nội bộ Moodle. */
  @Column({ type: 'varchar', length: 100 })
  groupKey!: string;

  @Column({ type: 'varchar', length: 100 })
  groupName!: string;

  /** Lô cập nhật gần nhất. */
  @Column({ type: 'uuid' })
  importBatchId!: string;

  @ManyToOne(() => Term, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'term_id' })
  term?: Relation<Term>;

  @ManyToOne(() => Course, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'course_id' })
  course?: Relation<Course>;

  @ManyToOne(() => ImportBatch, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'import_batch_id' })
  importBatch?: Relation<ImportBatch>;
}
