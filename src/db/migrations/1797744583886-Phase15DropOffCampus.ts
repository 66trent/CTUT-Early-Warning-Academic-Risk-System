import { MigrationInterface, QueryRunner } from 'typeorm';

export class Phase15DropOffCampus1797744583886 implements MigrationInterface {
  name = 'Phase15DropOffCampus1797744583886';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "session_attendances" DROP COLUMN "off_campus"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "session_attendances" ADD "off_campus" boolean`);
  }
}
