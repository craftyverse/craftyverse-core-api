import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateSubjectOfferingStaffTable1791384321410 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE "subject_offering"
            ADD CONSTRAINT "UQ_subject_offering_id_institution_id"
            UNIQUE ("id", "institution_id");
    `)

    await queryRunner.query(`
        CREATE TABLE "subject_offering_staff" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            "institution_id" uuid NOT NULL REFERENCES institution(id),
            "subject_offering_id" uuid NOT NULL,
            "user_id" uuid NOT NULL REFERENCES users(id),
            "role" varchar(50) NOT NULL,
            "created_at" timestamptz NOT NULL DEFAULT now(),
            "updated_at" timestamptz NOT NULL DEFAULT now(),
            "deleted_at" timestamptz,

            CONSTRAINT "FK_subject_offering_staff_offering_institution"
                FOREIGN KEY ("subject_offering_id", "institution_id")
                REFERENCES subject_offering ("id", "institution_id")
        );
    `)

    await queryRunner.query(`
        CREATE UNIQUE INDEX "UQ_subject_offering_staff_active_offering_user"
            ON "subject_offering_staff" ("subject_offering_id", "user_id")
            WHERE "deleted_at" IS NULL;
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        DROP TABLE "subject_offering_staff";
    `)

    await queryRunner.query(`
        ALTER TABLE "subject_offering"
            DROP CONSTRAINT "UQ_subject_offering_id_institution_id";
    `)
  }
}
