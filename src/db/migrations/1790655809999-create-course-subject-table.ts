import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateCourseSubjectTable1790655809999 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "subject"
        ADD CONSTRAINT "UQ_subject_id_institution_id" UNIQUE ("id", "institution_id")
    `)
    await queryRunner.query(`
      CREATE TABLE "course_subject" (
        "course_id" uuid NOT NULL,
        "subject_id" uuid NOT NULL,
        "institution_id" uuid NOT NULL,
        CONSTRAINT "PK_course_subject" PRIMARY KEY ("course_id", "subject_id"),
        CONSTRAINT "FK_course_subject_course_institution"
          FOREIGN KEY ("course_id", "institution_id") REFERENCES "course" ("id", "institution_id"),
        CONSTRAINT "FK_course_subject_subject_institution"
          FOREIGN KEY ("subject_id", "institution_id") REFERENCES "subject" ("id", "institution_id")
      )
    `)
    await queryRunner.query(`
      CREATE INDEX "IDX_course_subject_subject_institution" ON "course_subject" ("subject_id", "institution_id")
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Only discard memberships already represented by the restored subject.course_id.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM "course_subject" cs
          JOIN "subject" s ON s.id = cs.subject_id
          WHERE cs.course_id <> s.course_id
        ) THEN
          RAISE EXCEPTION 'Cannot drop course_subject: memberships differ from subject course assignments';
        END IF;
      END $$;
    `)
    await queryRunner.query(`DROP TABLE "course_subject"`)
    await queryRunner.query(`
      ALTER TABLE "subject" DROP CONSTRAINT "UQ_subject_id_institution_id"
    `)
  }
}
