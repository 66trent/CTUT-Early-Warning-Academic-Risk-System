import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { type DatasetSource } from '../enums';
import { Course } from './course.entity';
import { ImportBatch } from './import-batch.entity';
import { Term } from './term.entity';

/**
 * Nguồn của 1 lớp học phần phủ tới đâu (bản 3 — docs/rules/10): lúc sao lưu / xuất file, nhật ký
 * phủ từ – tới (độ mới nhóm truy cập), số bài cả học kỳ (chỉ để xét "khóa ít bài").
 */
@Entity('section_source_coverages')
@Index(['termId', 'sectionCode'], { unique: true })
@Index(['importBatchId'])
export class SectionSourceCoverage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 10 })
  termId!: string;

  @Column({ type: 'varchar', length: 20 })
  courseId!: string;

  @Column({ type: 'varchar', length: 30 })
  sectionCode!: string;

  @Column({ type: 'varchar', length: 20 })
  source!: DatasetSource;

  /** Phiên bản lệnh ghép / bộ đồng bộ sinh bộ dữ liệu. */
  @Column({ type: 'varchar', length: 30, nullable: true })
  builderVersion!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  logFrom!: Date | null;

  /** Nhật ký phủ tới — truy cập `STALE` khi `logUntil < asOf − logLagDays` (docs/rules/08). */
  @Column({ type: 'timestamptz', nullable: true })
  logUntil!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  backupAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  attendanceExportedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  gradebookExportedAt!: Date | null;

  /** Số bài cả học kỳ theo sao lưu cuối kỳ — CHỈ để xét "khóa ít bài". */
  @Column({ type: 'int', nullable: true })
  plannedActivityCount!: number | null;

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
