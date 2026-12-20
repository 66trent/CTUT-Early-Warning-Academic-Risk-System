import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { AttendanceMark } from '../enums';
import { Term } from './term.entity';
import { User } from './user.entity';

/**
 * Ghép ký hiệu điểm danh của 1 khóa (lớp học phần) về `P`/`L`/`E`/`A` (bản 3 — docs/rules/10).
 * Chỉ có dòng khi Admin ĐÃ xác nhận; điểm danh có ký hiệu chưa xác nhận → `UNMAPPED_STATUS`.
 * Là cấu hình (có Audit Log), không thuộc lô nhập — hoàn tác lô không xóa.
 */
@Entity('attendance_status_maps')
@Index(['termId', 'sectionCode', 'acronym'], { unique: true })
export class AttendanceStatusMap {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 10 })
  termId!: string;

  @Column({ type: 'varchar', length: 30 })
  sectionCode!: string;

  /** Ký hiệu gốc, giữ nguyên chữ hoa / thường như nguồn. */
  @Column({ type: 'varchar', length: 10 })
  acronym!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  description!: string | null;

  @Column({ type: 'enum', enum: AttendanceMark, enumName: 'attendance_mark' })
  mark!: AttendanceMark;

  /** `true` = Admin giữ nguyên trạng thái hệ thống / lệnh ghép đoán. */
  @Column({ type: 'boolean' })
  guessed!: boolean;

  @Column({ type: 'varchar', length: 20, nullable: true })
  confirmedBy!: string | null;

  @Column({ type: 'timestamptz' })
  confirmedAt!: Date;

  @ManyToOne(() => Term, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'term_id' })
  term?: Relation<Term>;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'confirmed_by' })
  confirmer?: Relation<User>;
}
