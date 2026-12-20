import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { type LearningResourceType } from '../enums';
import { Course } from './course.entity';
import { ImportBatch } from './import-batch.entity';
import { Term } from './term.entity';

/** Tài liệu đăng trên khóa (bản 3 — docs/rules/10). Tài liệu ẩn với sinh viên không nạp. */
@Entity('learning_resources')
@Index(['termId', 'sectionCode', 'resourceKey'], { unique: true })
@Index(['importBatchId'])
export class LearningResource {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 10 })
  termId!: string;

  @Column({ type: 'varchar', length: 20 })
  courseId!: string;

  @Column({ type: 'varchar', length: 30 })
  sectionCode!: string;

  /** Mã ổn định (`ma_tai_lieu`): ID number nếu có, không thì `<loại>|<tên chuẩn hóa>`. */
  @Column({ type: 'varchar', length: 150 })
  resourceKey!: string;

  @Column({ type: 'varchar', length: 20 })
  resourceType!: LearningResourceType;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  /** Lúc hiện cho sinh viên (thêm vào khóa, hoặc ngày mở của giới hạn theo ngày nếu muộn hơn). */
  @Column({ type: 'timestamptz' })
  postedAt!: Date;

  /** `true` = chỉ áp dụng cho đối tượng trong `ContentAudience`. */
  @Column({ type: 'boolean', default: false })
  restricted!: boolean;

  @Column({ type: 'varchar', length: 50, nullable: true })
  sourceRef!: string | null;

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
