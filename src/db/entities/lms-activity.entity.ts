import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { LmsActivityType } from '../enums';
import { Course } from './course.entity';
import { ImportBatch } from './import-batch.entity';
import { Term } from './term.entity';

/**
 * 1 bài trên LMS của 1 lớp học phần (docs/rules/10): trắc nghiệm hoặc bài thực hành, 1 hạn nộp
 * / bài. Sinh viên chỉ bị xét bài của lớp học phần mình (`Enrollment.sectionCode`).
 */
@Entity('lms_activities')
@Index(['courseId', 'termId', 'sectionCode', 'activityType', 'activityKey'], { unique: true })
@Index(['importBatchId'])
export class LmsActivity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 20 })
  courseId!: string;

  @Column({ type: 'varchar', length: 10 })
  termId!: string;

  @Column({ type: 'varchar', length: 30 })
  sectionCode!: string;

  @Column({ type: 'enum', enum: LmsActivityType, enumName: 'lms_activity_type' })
  activityType!: LmsActivityType;

  /** `ma_bai`, hoặc tên bài đã chuẩn hóa khi nguồn không có mã. */
  @Column({ type: 'varchar', length: 100 })
  activityKey!: string;

  @Column({ type: 'varchar', length: 200 })
  activityName!: string;

  /** Hạn nộp chung — bản 2 bắt buộc với bài thực hành; bản 3 cho phép trống (bài không có hạn). */
  @Column({ type: 'timestamptz', nullable: true })
  dueAt!: Date | null;

  /** Bản 3: giờ "cho nộp từ" / giờ mở trắc nghiệm (LMS-07). */
  @Column({ type: 'timestamptz', nullable: true })
  opensAt!: Date | null;

  /** Bản 3: lúc bài được thêm vào khóa (sao lưu) — LMS-07 khi không có `opensAt`. */
  @Column({ type: 'timestamptz', nullable: true })
  addedAt!: Date | null;

  /** Bản 3: điểm tối đa của bài (sổ điểm). */
  @Column({ type: 'double precision', nullable: true })
  maxScore!: number | null;

  /** Bản 3: `true` = chỉ áp dụng cho đối tượng trong `ContentAudience`. */
  @Column({ type: 'boolean', default: false })
  restricted!: boolean;

  /** Bản 3: id nội bộ của nguồn — chỉ tra cứu, KHÔNG dùng làm khóa. */
  @Column({ type: 'varchar', length: 50, nullable: true })
  sourceRef!: string | null;

  /** Lô cập nhật gần nhất. */
  @Column({ type: 'uuid' })
  importBatchId!: string;

  @ManyToOne(() => Course, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'course_id' })
  course?: Relation<Course>;

  @ManyToOne(() => Term, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'term_id' })
  term?: Relation<Term>;

  @ManyToOne(() => ImportBatch, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'import_batch_id' })
  importBatch?: Relation<ImportBatch>;
}
