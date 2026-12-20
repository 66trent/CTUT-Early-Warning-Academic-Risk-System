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
import { SectionGroup } from './section-group.entity';
import { Term } from './term.entity';

/**
 * 1 buổi học của 1 lớp học phần (bản 3 — docs/rules/10), thay mẫu số theo tiết của
 * `AttendanceSummary`. Buổi chờ / bỏ sót / nghi lỗi KHÔNG lưu cờ — rule-engine suy ra tại `asOf`.
 */
@Entity('class_sessions')
@Index(['termId', 'sectionCode', 'sessionKey'], { unique: true })
@Index(['termId', 'courseId'])
@Index(['groupId'])
@Index(['importBatchId'])
export class ClassSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 10 })
  termId!: string;

  @Column({ type: 'varchar', length: 20 })
  courseId!: string;

  @Column({ type: 'varchar', length: 30 })
  sectionCode!: string;

  /** Mã ổn định (`ma_buoi`) — giờ bắt đầu giờ Việt Nam + `|<mã nhóm>` nếu buổi theo nhóm. */
  @Column({ type: 'varchar', length: 100 })
  sessionKey!: string;

  @Column({ type: 'timestamptz' })
  startAt!: Date;

  /** 1–600. Luật đếm theo buổi; thời lượng dùng cho lúc kết thúc buổi (ENG-03) + kiểm tra chất lượng. */
  @Column({ type: 'int' })
  durationMinutes!: number;

  /** NULL = buổi của cả lớp học phần. */
  @Column({ type: 'uuid', nullable: true })
  groupId!: string | null;

  /** Lúc giảng viên tạo buổi (nếu nguồn có) — tổng số buổi `T` tại `asOf` (docs/rules/08). */
  @Column({ type: 'timestamptz', nullable: true })
  sourceCreatedAt!: Date | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description!: string | null;

  /** Id nội bộ của nguồn — chỉ tra cứu, KHÔNG dùng làm khóa. */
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

  @ManyToOne(() => SectionGroup, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'group_id' })
  group?: Relation<SectionGroup>;

  @ManyToOne(() => ImportBatch, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'import_batch_id' })
  importBatch?: Relation<ImportBatch>;
}
