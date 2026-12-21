import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 17 — bộ luật 3 chạy song song bộ luật 2 (người dùng chốt 2026-12-20, docs/rules/08, 11):
 * `rule_versions.rule_set` (`V2` mặc định cho mọi phiên bản cũ), tối đa 1 phiên bản ACTIVE / (luật,
 * bộ luật); giá trị `ENGAGEMENT` của `rule_group` (nhóm truy cập `ENG-*`). Chỉ thêm — không mất dữ liệu.
 */
export class Phase17RuleSetV31797814000000 implements MigrationInterface {
  name = 'Phase17RuleSetV31797814000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "public"."rule_group" RENAME TO "rule_group_old"`);
    await queryRunner.query(
      `CREATE TYPE "public"."rule_group" AS ENUM('ATTENDANCE', 'ACADEMIC', 'LMS', 'COMBINED', 'EXCEPTION', 'ENGAGEMENT', 'RISK_SCORE')`,
    );
    await queryRunner.query(
      `ALTER TABLE "rules" ALTER COLUMN "rule_group" TYPE "public"."rule_group" USING "rule_group"::"text"::"public"."rule_group"`,
    );
    await queryRunner.query(`DROP TYPE "public"."rule_group_old"`);
    await queryRunner.query(
      `ALTER TABLE "rule_versions" ADD "rule_set" character varying(2) NOT NULL DEFAULT 'V2'`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_rule_versions_single_active"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_rule_versions_single_active" ON "rule_versions" ("rule_code", "rule_set") WHERE "status" = 'ACTIVE'`,
    );
  }

  /**
   * Gỡ: phiên bản bộ 3 đang áp dụng chuyển `INACTIVE` (để index cũ "1 ACTIVE / luật" tạo lại được),
   * luật nhóm truy cập chuyển về `EXCEPTION` (giá trị enum bị bỏ). Dùng khi cần quay lại Phase 16.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_rule_versions_single_active"`);
    await queryRunner.query(
      `UPDATE "rule_versions" SET "status" = 'INACTIVE' WHERE "rule_set" = 'V3' AND "status" = 'ACTIVE'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_rule_versions_single_active" ON "rule_versions" ("rule_code") WHERE "status" = 'ACTIVE'`,
    );
    await queryRunner.query(`ALTER TABLE "rule_versions" DROP COLUMN "rule_set"`);
    await queryRunner.query(
      `UPDATE "rules" SET "rule_group" = 'EXCEPTION' WHERE "rule_group" = 'ENGAGEMENT'`,
    );
    await queryRunner.query(`ALTER TYPE "public"."rule_group" RENAME TO "rule_group_old"`);
    await queryRunner.query(
      `CREATE TYPE "public"."rule_group" AS ENUM('ATTENDANCE', 'ACADEMIC', 'LMS', 'COMBINED', 'EXCEPTION', 'RISK_SCORE')`,
    );
    await queryRunner.query(
      `ALTER TABLE "rules" ALTER COLUMN "rule_group" TYPE "public"."rule_group" USING "rule_group"::"text"::"public"."rule_group"`,
    );
    await queryRunner.query(`DROP TYPE "public"."rule_group_old"`);
  }
}
