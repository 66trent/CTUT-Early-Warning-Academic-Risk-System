import {
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';
import { Term } from './term.entity';

/**
 * Quy tắc tự nhận lớp học phần từ Moodle của 1 học kỳ (Phase 18b — docs/rules/12). Không có dòng =
 * chưa bật. Khóa được nhận khi thuộc danh mục đã chọn, có Course ID number 12 chữ số và bắt đầu trong
 * học kỳ.
 */
@Entity('moodle_term_rules')
export class MoodleTermRule {
  @PrimaryColumn({ type: 'varchar', length: 10 })
  termId!: string;

  @Column({ type: 'boolean', default: false })
  autoLink!: boolean;

  /** Id danh mục Moodle (gồm cả danh mục con). NULL = mọi danh mục. */
  @Column({ type: 'jsonb', nullable: true })
  categoryIds!: number[] | null;

  @Column({ type: 'varchar', length: 20 })
  updatedBy!: string;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;

  @OneToOne(() => Term, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'term_id' })
  term?: Relation<Term>;
}
