import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateAcademicPeriodTable1791240237768 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        CREATE TABLE "academic_period" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            "institution_id" uuid NOT NULL REFERENCES institution(id),
            name varchar(256) NOT NULL,
            "starts_on" timestamptz,
            "ends_on" timestamptz,
            "created_at" timestamptz NOT NULL DEFAULT now(),
            "updated_at" timestamptz NOT NULL DEFAULT now(),
            "deleted_at" timestamptz,

            CONSTRAINT "UQ_academic_period_id_institution_id"
                UNIQUE ("id", "institution_id"),
            
            CONSTRAINT "CHECK_start_on_end_on"
                CHECK ("ends_on" >= "starts_on")
        )
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "academic_period"`)
  }
}
