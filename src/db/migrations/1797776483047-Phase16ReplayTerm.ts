import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 16 — học kỳ chạy lại theo tuần (docs/rules/09, 11): `terms.is_replay/replay_week/replay_dataset_ref`,
 * `evaluation_runs.replay_week` (UNIQUE từng phần theo học kỳ × tuần), giá trị `REPLAY_WEEK` của
 * `evaluation_trigger`. Chỉ thêm — không mất dữ liệu.
 */
export class Phase16ReplayTerm1797776483047 implements MigrationInterface {
  name = 'Phase16ReplayTerm1797776483047';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "terms" ADD "is_replay" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "terms" ADD "replay_week" integer`);
    await queryRunner.query(`ALTER TABLE "terms" ADD "replay_dataset_ref" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "evaluation_runs" ADD "replay_week" integer`);
    await queryRunner.query(
      `ALTER TYPE "public"."evaluation_trigger" RENAME TO "evaluation_trigger_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."evaluation_trigger" AS ENUM('AUTO_AFTER_IMPORT', 'MANUAL', 'SCHEDULED', 'TERM_CLOSING', 'REPLAY_WEEK')`,
    );
    await queryRunner.query(
      `ALTER TABLE "evaluation_runs" ALTER COLUMN "trigger" TYPE "public"."evaluation_trigger" USING "trigger"::"text"::"public"."evaluation_trigger"`,
    );
    await queryRunner.query(`DROP TYPE "public"."evaluation_trigger_old"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_evaluation_runs_replay_week" ON "evaluation_runs" ("term_id", "replay_week") WHERE "replay_week" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_evaluation_runs_replay_week"`);
    await queryRunner.query(
      `CREATE TYPE "public"."evaluation_trigger_old" AS ENUM('AUTO_AFTER_IMPORT', 'MANUAL', 'SCHEDULED', 'TERM_CLOSING')`,
    );
    await queryRunner.query(
      `ALTER TABLE "evaluation_runs" ALTER COLUMN "trigger" TYPE "public"."evaluation_trigger_old" USING "trigger"::"text"::"public"."evaluation_trigger_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."evaluation_trigger"`);
    await queryRunner.query(
      `ALTER TYPE "public"."evaluation_trigger_old" RENAME TO "evaluation_trigger"`,
    );
    await queryRunner.query(`ALTER TABLE "evaluation_runs" DROP COLUMN "replay_week"`);
    await queryRunner.query(`ALTER TABLE "terms" DROP COLUMN "replay_dataset_ref"`);
    await queryRunner.query(`ALTER TABLE "terms" DROP COLUMN "replay_week"`);
    await queryRunner.query(`ALTER TABLE "terms" DROP COLUMN "is_replay"`);
  }
}
