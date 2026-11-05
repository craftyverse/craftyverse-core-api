import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddOfferingModeToSubjectOffeirng1793318571089 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE "subject_offering"
            ADD COLUMN "delivery_mode" varchar(20) NOT NULL;
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE "subject_offering"
            DROP COLUMN "delivery_mode";
    `)
  }
}
