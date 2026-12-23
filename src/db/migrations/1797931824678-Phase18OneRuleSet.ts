import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 18 — còn 1 bộ luật và 1 đường dữ liệu theo buổi / bài / ngày (người dùng chốt 2026-12-22,
 * docs/rules/08–12):
 *  - Phiên bản luật của bộ cũ (`rule_set = 'V2'`): chưa có bằng chứng nào trỏ tới → xóa; đã có →
 *    lưu trữ (`ARCHIVED`) để cảnh báo cũ vẫn đọc được. Luật chỉ có ở bộ cũ: xóa nếu không còn phiên
 *    bản, còn thì lưu trữ. Bỏ cột `rule_set`, trở lại "1 phiên bản đang áp dụng / luật".
 *  - XÓA 2 bảng `attendance_summaries` (điểm danh theo tiết), `course_results` (kết quả học phần) và
 *    các cột không còn dùng `moodle_course_links.total_periods_override`,
 *    `lms_assignment_submissions.extended_due_at` (gia hạn nay ở `lms_due_overrides`). MẤT DỮ LIỆU — sao lưu trước (`npm run backup`).
 */
export class Phase18OneRuleSet1797931824678 implements MigrationInterface {
  name = 'Phase18OneRuleSet1797931824678';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "rule_versions" v WHERE v."rule_set" = 'V2'
        AND NOT EXISTS (SELECT 1 FROM "rule_triggers" t WHERE t."rule_version_id" = v."id")
        AND NOT EXISTS (SELECT 1 FROM "risk_score_logs" l WHERE l."rule_version_id" = v."id")`);
    await queryRunner.query(
      `UPDATE "rule_versions" SET "status" = 'ARCHIVED', "effective_to" = COALESCE("effective_to", now()) WHERE "rule_set" = 'V2'`,
    );
    await queryRunner.query(`
      DELETE FROM "rules" r
      WHERE NOT EXISTS (SELECT 1 FROM "rule_versions" v WHERE v."rule_code" = r."rule_code")
        AND NOT EXISTS (SELECT 1 FROM "rule_triggers" t WHERE t."rule_code" = r."rule_code")`);
    await queryRunner.query(`
      UPDATE "rules" r SET "status" = 'ARCHIVED'
      WHERE NOT EXISTS (SELECT 1 FROM "rule_versions" v
                        WHERE v."rule_code" = r."rule_code" AND v."rule_set" = 'V3')`);
    await queryRunner.query(`DROP INDEX "public"."UQ_rule_versions_single_active"`);
    await queryRunner.query(`ALTER TABLE "rule_versions" DROP COLUMN "rule_set"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_rule_versions_single_active" ON "rule_versions" ("rule_code") WHERE "status" = 'ACTIVE'`,
    );
    await queryRunner.query(
      `ALTER TABLE "moodle_course_links" DROP COLUMN "total_periods_override"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_assignment_submissions" DROP COLUMN "extended_due_at"`,
    );
    await queryRunner.query(`DROP TABLE "attendance_summaries"`);
    await queryRunner.query(`DROP TABLE "course_results"`);
  }

  /** Gỡ: dựng lại cấu trúc (bảng RỖNG, mọi phiên bản luật còn lại là bộ 3) — dữ liệu lấy từ bản sao lưu. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "course_results" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "enrollment_id" uuid NOT NULL,
        "process_score" double precision, "exam_score" double precision,
        "letter_grade" character varying(2) NOT NULL, "passed" boolean NOT NULL,
        "import_batch_id" uuid NOT NULL, "published_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "imported_at" TIMESTAMP WITH TIME ZONE NOT NULL, "eligible_for_exam" boolean,
        "absent_from_exam" boolean,
        CONSTRAINT "PK_40df244272069607bcbd611e513" PRIMARY KEY ("id"),
        CONSTRAINT "FK_257022247f4dd242a9eb34e10d5" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("enrollment_id") ON DELETE RESTRICT,
        CONSTRAINT "FK_849dd2fdc688844735685e8b646" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT)`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_257022247f4dd242a9eb34e10d" ON "course_results" ("enrollment_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_849dd2fdc688844735685e8b64" ON "course_results" ("import_batch_id")`,
    );
    await queryRunner.query(`
      CREATE TABLE "attendance_summaries" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "enrollment_id" uuid NOT NULL,
        "snapshot_date" TIMESTAMP WITH TIME ZONE NOT NULL, "excused_absence" integer NOT NULL,
        "unexcused_absence" integer NOT NULL, "section_code" character varying(30) NOT NULL,
        "import_batch_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "total_periods" integer NOT NULL,
        CONSTRAINT "PK_9d73f4f9b9389ea8ce6928a3e65" PRIMARY KEY ("id"),
        CONSTRAINT "FK_f578cea0bf1fb7bee03db4519fe" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("enrollment_id") ON DELETE RESTRICT,
        CONSTRAINT "FK_ccd90947c60ddae222b9287bf1a" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT)`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_bcbe36d61f191d63fb4f80f7d6" ON "attendance_summaries" ("enrollment_id", "snapshot_date")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ccd90947c60ddae222b9287bf1" ON "attendance_summaries" ("import_batch_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_assignment_submissions" ADD "extended_due_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "moodle_course_links" ADD "total_periods_override" integer`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_rule_versions_single_active"`);
    await queryRunner.query(
      `ALTER TABLE "rule_versions" ADD "rule_set" character varying(2) NOT NULL DEFAULT 'V3'`,
    );
    await queryRunner.query(`ALTER TABLE "rule_versions" ALTER COLUMN "rule_set" SET DEFAULT 'V2'`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_rule_versions_single_active" ON "rule_versions" ("rule_code", "rule_set") WHERE "status" = 'ACTIVE'`,
    );
  }
}
