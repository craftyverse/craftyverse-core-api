import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddTimezoneToLocation1786351922666 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE "location" ADD COLUMN "timezone" text;
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE "location" DROP COLUMN "timezone";
    `)
  }
}
