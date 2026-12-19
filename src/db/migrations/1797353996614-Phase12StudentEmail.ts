import { MigrationInterface, QueryRunner } from 'typeorm';

export class Phase12StudentEmail1797353996614 implements MigrationInterface {
  name = 'Phase12StudentEmail1797353996614';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notifications" ADD "intervention_id" uuid`);
    await queryRunner.query(`DROP INDEX "public"."IDX_935ceb01a7f1577d4d17a0a5a5"`);
    await queryRunner.query(
      `ALTER TABLE "notifications" ALTER COLUMN "evaluation_run_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_935ceb01a7f1577d4d17a0a5a5" ON "notifications" ("alert_id", "channel", "event", "evaluation_run_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD CONSTRAINT "FK_8bb099fc51c7f5807bf566be647" FOREIGN KEY ("intervention_id") REFERENCES "interventions"("intervention_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP CONSTRAINT "FK_8bb099fc51c7f5807bf566be647"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_935ceb01a7f1577d4d17a0a5a5"`);
    await queryRunner.query(
      `ALTER TABLE "notifications" ALTER COLUMN "evaluation_run_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_935ceb01a7f1577d4d17a0a5a5" ON "notifications" ("alert_id", "channel", "event", "evaluation_run_id") `,
    );
    await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN "intervention_id"`);
  }
}
