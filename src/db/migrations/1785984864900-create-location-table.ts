import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateLocationTable1785984864900 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "location" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "address_line_1" varchar(500),
        "address_line_2" varchar(500),
        city varchar(50) NOT NULL,
        state varchar(50) NOT NULL,
        country varchar(50) NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        "deleted_at" timestamp
      );
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE "location";
    `)
  }
}
