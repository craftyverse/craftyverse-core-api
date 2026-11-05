import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateSubjectOfferingEnrolmentTable1793320357571 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        CREATE TABLE "subject_offering_enrolment" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            "institution_id" uuid NOT NULL REFERENCES institution(id),
            "subject_offering_id" uuid NOT NULL,
            "user_id" uuid NOT NULL REFERENCES users(id),
            "status" varchar(20) NOT NULL,
            "enrolled_at" timestamptz NOT NULL DEFAULT now(),
            "withdrawn_at" timestamptz,
            "completed_at" timestamptz,
            "created_at" timestamptz NOT NULL DEFAULT now(),
            "updated_at" timestamptz NOT NULL DEFAULT now(),
            "deleted_at" timestamptz,

            CONSTRAINT "FK_subject_offering_enrolment_offering_institution"
                FOREIGN KEY ("subject_offering_id", "institution_id")
                REFERENCES subject_offering ("id", "institution_id")
        )
    `)

    await queryRunner.query(`
        CREATE UNIQUE INDEX "UQ_subject_offering_enrolment_active_offering_user"
            ON "subject_offering_enrolment" ("subject_offering_id", "user_id")
            WHERE "deleted_at" IS NULL;
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "subject_offering_enrolment"`)
  }
}
