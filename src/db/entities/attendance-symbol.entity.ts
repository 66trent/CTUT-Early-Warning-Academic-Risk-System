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
import { User } from './user.entity';

/**
 * Bảng ký hiệu điểm danh CHUNG của trường (Phase 18b — docs/rules/10): Admin xác nhận 1 ký hiệu 1 lần,
 * mọi lớp dùng cùng ký hiệu + cùng mô tả được ghép theo. Mô tả khác → coi là ký hiệu khác, vẫn hỏi.
 */
@Entity('attendance_symbols')
@Index(['acronym', 'descriptionKey'], { unique: true })
export class AttendanceSymbol {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Ký hiệu gốc, giữ nguyên chữ hoa / thường. */
  @Column({ type: 'varchar', length: 10 })
  acronym!: string;

  /** Mô tả đã chuẩn hóa (chữ thường, gộp khoảng trắng); '' = nguồn không có mô tả. */
  @Column({ type: 'varchar', length: 100 })
  descriptionKey!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  description!: string | null;

  @Column({ type: 'enum', enum: AttendanceMark, enumName: 'attendance_mark' })
  mark!: AttendanceMark;

  @Column({ type: 'varchar', length: 20, nullable: true })
  confirmedBy!: string | null;

  @Column({ type: 'timestamptz' })
  confirmedAt!: Date;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'confirmed_by' })
  confirmer?: Relation<User>;
}
