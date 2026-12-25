import { type MigrationInterface, type QueryRunner } from 'typeorm';

export class Phase18bMoodleFlow1798036536844 implements MigrationInterface {
  name = 'Phase18bMoodleFlow1798036536844';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "attendance_symbols" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "acronym" character varying(10) NOT NULL, "description_key" character varying(100) NOT NULL, "description" character varying(100), "mark" "public"."attendance_mark" NOT NULL, "confirmed_by" character varying(20), "confirmed_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_0b3851a9d9e3836bd6f63286655" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_5d37cae1609d1730660ad6d92d" ON "attendance_symbols" ("acronym", "description_key") `,
    );
    await queryRunner.query(
      `CREATE TABLE "moodle_connection_state" ("id" integer NOT NULL, "status" character varying(10) NOT NULL, "since" TIMESTAMP WITH TIME ZONE NOT NULL, "last_ok_at" TIMESTAMP WITH TIME ZONE, "last_error" text, "site_url" character varying(255), CONSTRAINT "PK_5f3f6429ecff24fc05b564305ac" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "moodle_term_rules" ("term_id" character varying(10) NOT NULL, "auto_link" boolean NOT NULL DEFAULT false, "category_ids" jsonb, "updated_by" character varying(20) NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_070e781dd88a0e43f0e6bec220b" PRIMARY KEY ("term_id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "moodle_course_links" ADD "moodle_category" character varying(255)`,
    );
    await queryRunner.query(`ALTER TABLE "moodle_course_links" ADD "moodle_counts" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "moodle_course_links" ADD "auto_linked" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "moodle_course_links" ADD "moodle_changed_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "moodle_sync_runs" ADD "heartbeat_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "update_notifications" ADD "kind" character varying(20) NOT NULL DEFAULT 'EVALUATION'`,
    );
    await queryRunner.query(
      `ALTER TABLE "update_notifications" DROP CONSTRAINT "FK_92193298f5179a4a644c4da99df"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_234b348096a9afda9d6cc4104c"`);
    await queryRunner.query(
      `ALTER TABLE "update_notifications" ALTER COLUMN "evaluation_run_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "update_notifications" ALTER COLUMN "term_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_234b348096a9afda9d6cc4104c" ON "update_notifications" ("evaluation_run_id", "recipient_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "attendance_symbols" ADD CONSTRAINT "FK_c9d3bc5e5114c20d680f0d99229" FOREIGN KEY ("confirmed_by") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "moodle_term_rules" ADD CONSTRAINT "FK_070e781dd88a0e43f0e6bec220b" FOREIGN KEY ("term_id") REFERENCES "terms"("term_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "update_notifications" ADD CONSTRAINT "FK_92193298f5179a4a644c4da99df" FOREIGN KEY ("evaluation_run_id") REFERENCES "evaluation_runs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    // Bảng ký hiệu chung: lấy từ các ghép Admin đã xác nhận, bỏ ký hiệu bị ghép khác nhau giữa các
    // lớp và ghép do lệnh chạy lại tự đoán (docs/rules/10).
    await queryRunner.query(`INSERT INTO "attendance_symbols" ("acronym", "description_key", "description", "mark", "confirmed_by", "confirmed_at")
            SELECT m."acronym", lower(regexp_replace(btrim(coalesce(m."description", '')), '[[:space:]]+', ' ', 'g')),
                   min(m."description"), min(m."mark"::text)::"public"."attendance_mark",
                   (array_agg(m."confirmed_by" ORDER BY m."confirmed_at" DESC))[1], max(m."confirmed_at")
            FROM "attendance_status_maps" m JOIN "terms" t ON t."term_id" = m."term_id"
            WHERE NOT t."is_replay"
            GROUP BY 1, 2 HAVING count(DISTINCT m."mark") = 1`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "update_notifications" DROP CONSTRAINT "FK_92193298f5179a4a644c4da99df"`,
    );
    await queryRunner.query(
      `ALTER TABLE "moodle_term_rules" DROP CONSTRAINT "FK_070e781dd88a0e43f0e6bec220b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendance_symbols" DROP CONSTRAINT "FK_c9d3bc5e5114c20d680f0d99229"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_234b348096a9afda9d6cc4104c"`);
    // Thông báo kết nối Moodle không gắn lần đánh giá → bản cũ không chứa được.
    await queryRunner.query(
      `DELETE FROM "update_notifications" WHERE "evaluation_run_id" IS NULL OR "term_id" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "update_notifications" ALTER COLUMN "term_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "update_notifications" ALTER COLUMN "evaluation_run_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_234b348096a9afda9d6cc4104c" ON "update_notifications" ("recipient_id", "evaluation_run_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "update_notifications" ADD CONSTRAINT "FK_92193298f5179a4a644c4da99df" FOREIGN KEY ("evaluation_run_id") REFERENCES "evaluation_runs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(`ALTER TABLE "update_notifications" DROP COLUMN "kind"`);
    await queryRunner.query(`ALTER TABLE "moodle_sync_runs" DROP COLUMN "heartbeat_at"`);
    await queryRunner.query(`ALTER TABLE "moodle_course_links" DROP COLUMN "moodle_changed_at"`);
    await queryRunner.query(`ALTER TABLE "moodle_course_links" DROP COLUMN "auto_linked"`);
    await queryRunner.query(`ALTER TABLE "moodle_course_links" DROP COLUMN "moodle_counts"`);
    await queryRunner.query(`ALTER TABLE "moodle_course_links" DROP COLUMN "moodle_category"`);
    await queryRunner.query(`DROP TABLE "moodle_term_rules"`);
    await queryRunner.query(`DROP TABLE "moodle_connection_state"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5d37cae1609d1730660ad6d92d"`);
    await queryRunner.query(`DROP TABLE "attendance_symbols"`);
  }
}
