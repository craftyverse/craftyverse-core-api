import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateCourseTable1786085776217 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        CREATE TABLE "course" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            "institution_id" uuid NOT NULL REFERENCES institution("id"),
            "faculty_id" uuid NOT NULL,
            "created_by" uuid NOT NULL REFERENCES users("id"),
            type varchar(20) NOT NULL,
            name varchar(256) NOT NULL,
            code varchar(10) NOT NULL,
            description text,
            status varchar(50) NOT NULL,
            "created_at" timestamp NOT NULL DEFAULT now(),
            "updated_at" timestamp NOT NULL DEFAULT now(),
            "deleted_at" timestamp,
            CONSTRAINT "FK_course_faculty_institution"
              FOREIGN KEY ("faculty_id", "institution_id")
              REFERENCES faculty("id", "institution_id")
        );
    `)

    await queryRunner.query(`
        CREATE UNIQUE INDEX "UQ_course_active_faculty_name"
        ON "course" ("faculty_id", LOWER("name"))
        WHERE "deleted_at" IS NULL;
    `)

    await queryRunner.query(`
        ALTER TABLE "course"
        ADD CONSTRAINT "UQ_course_id_institution_id"
        UNIQUE ("id", "institution_id");
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_course_faculty_institution"
        ON "course" ("faculty_id", "institution_id");
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_course_institution_id"
        ON "course" ("institution_id");
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_course_created_by"
        ON "course" ("created_by");
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        DROP TABLE "course";
    `)
  }
}
