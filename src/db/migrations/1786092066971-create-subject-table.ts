import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateSubjectTable1786092066971 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        CREATE TABLE "subject" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            "institution_id" uuid NOT NULL REFERENCES institution(id),
            "course_id" uuid NOT NULL,
            "created_by" uuid NOT NULL REFERENCES users(id),
            type varchar(20) NOT NULL,
            name varchar(256) NOT NULL,
            code varchar(10) NOT NULL,
            "abbreviated_name" varchar(256),
            description text,
            "theme_color" varchar(9),
            "brand_image_asset_id" varchar(256),
            "coordinator_id" uuid REFERENCES users(id),
            status varchar(50) NOT NULL,
            "created_at" timestamp NOT NULL DEFAULT now(),
            "updated_at" timestamp NOT NULL DEFAULT now(),
            "deleted_at" timestamp,
            CONSTRAINT "FK_subject_course_institution"
              FOREIGN KEY ("course_id", "institution_id")
              REFERENCES course("id", "institution_id")
        );
    `)

    await queryRunner.query(`
        CREATE UNIQUE INDEX "UQ_subject_active_course_name"
        ON "subject" ("course_id", LOWER("name"))
        WHERE "deleted_at" IS NULL;
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_subject_course_institution"
        ON "subject" ("course_id", "institution_id");
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_subject_institution_id"
        ON "subject" ("institution_id");
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_subject_created_by"
        ON "subject" ("created_by");
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_subject_coordinator_id"
        ON "subject" ("coordinator_id");
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        DROP TABLE "subject";
    `)
  }
}
