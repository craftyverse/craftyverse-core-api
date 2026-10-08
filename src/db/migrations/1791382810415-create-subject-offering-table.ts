import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateSubjectOfferingTable1791382810415 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "subject_offering" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "institution_id" uuid NOT NULL REFERENCES institution(id),
        "subject_id" uuid NOT NULL,
        "academic_period_id" uuid NOT NULL,
        "code" varchar(32) NOT NULL,
        "status" varchar(50) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "deleted_at" timestamptz,

        CONSTRAINT "FK_subject_offering_subject_institution"
          FOREIGN KEY ("subject_id", "institution_id")
          REFERENCES subject ("id", "institution_id"),

        CONSTRAINT "FK_subject_offering_period_institution"
          FOREIGN KEY ("academic_period_id", "institution_id")
          REFERENCES academic_period ("id", "institution_id")
      );
    `)

    await queryRunner.query(`
      CREATE INDEX "IDX_subject_offering_subject_institution"
      ON "subject_offering" ("subject_id", "institution_id")
    `)

    await queryRunner.query(`
      CREATE INDEX "IDX_subject_offering_period_institution"
      ON "subject_offering" ("academic_period_id", "institution_id")
    `)

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_subject_offering_active_institution_code"
      ON "subject_offering" ("institution_id", LOWER(BTRIM("code")))
      WHERE "deleted_at" IS NULL
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "subject_offering"`)
  }
}
