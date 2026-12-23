import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { type MoodleSyncMode, type MoodleSyncStatus, type MoodleSyncTrigger } from '../enums';
import { Term } from './term.entity';

/** Kết quả đọc 1 khóa học trong 1 lần đồng bộ. */
export interface MoodleSyncCourseStats {
  linkId: string;
  sectionCode: string;
  courseId: string;
  /** Số dòng bộ dữ liệu chuẩn sinh ra (trước kiểm tra) + vài số để Admin đối chiếu với Moodle. */
  rows: number;
  students: number;
  sessions: number;
  activities: number;
  unknownStudents: number;
  /** Mục cần xem của kiểm tra chéo (VD bài không đặt hạn nộp). */
  notes: string[];
  /** true = dữ liệu y hệt đợt nhập gần nhất của khóa → không tạo đợt nhập. */
  unchanged: boolean;
  error: string | null;
}

export interface MoodleSyncStats {
  courses: MoodleSyncCourseStats[];
}

/** Mã lớp học phần → đợt nhập (mỗi khóa 1 đợt `COURSE_DATASET`). */
export type MoodleSyncBatchIds = Record<string, string>;

/**
 * 1 lần đồng bộ Moodle (Phase 10b — docs/rules/12): đọc các khóa đã bật của 1 học kỳ → mỗi khóa 1
 * đợt nhập `COURSE_DATASET` nguồn `MOODLE` (Phase 18). Chạy tay: các đợt nhập chờ Admin xác nhận.
 */
@Entity('moodle_sync_runs')
@Index(['termId', 'createdAt'])
export class MoodleSyncRun {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 10 })
  termId!: string;

  /** Nguồn kích hoạt — `MOODLE_SYNC_TRIGGERS`. */
  @Column({ type: 'varchar', length: 20 })
  trigger!: MoodleSyncTrigger;

  /** Chế độ của các khóa trong lần này: `MANUAL` → lô chờ xác nhận; `AUTO` → tự xác nhận (Phase 10c). */
  @Column({ type: 'varchar', length: 10, default: 'MANUAL' })
  mode!: MoodleSyncMode;

  /** Khóa được đọc (NULL = mọi khóa đã bật cùng chế độ của học kỳ). */
  @Column({ type: 'jsonb', nullable: true })
  linkIds!: string[] | null;

  @Column({ type: 'varchar', length: 20 })
  requestedBy!: string;

  /** `QUEUED` → `RUNNING` → `STAGED` (đã tạo lô) / `NO_CHANGE` / `FAILED`. */
  @Column({ type: 'varchar', length: 20 })
  status!: MoodleSyncStatus;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  batchIds!: MoodleSyncBatchIds;

  @Column({ type: 'jsonb', nullable: true })
  stats!: MoodleSyncStats | null;

  @Column({ type: 'text', nullable: true })
  errorMessage!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  finishedAt!: Date | null;

  @ManyToOne(() => Term, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'term_id' })
  term?: Relation<Term>;
}
