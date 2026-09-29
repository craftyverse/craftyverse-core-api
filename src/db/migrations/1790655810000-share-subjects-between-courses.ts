import type { MigrationInterface, QueryRunner } from 'typeorm'

export class ShareSubjectsBetweenCourses1790655810000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Preserve memberships for soft-deleted subjects as well as active subjects.
    await queryRunner.query(`
      INSERT INTO "course_subject" ("course_id", "subject_id", "institution_id")
      SELECT "course_id", "id", "institution_id" FROM "subject"
    `)

    await queryRunner.query(`DROP INDEX "UQ_subject_active_course_name"`)
    await queryRunner.query(`DROP INDEX "IDX_subject_course_institution"`)
    await queryRunner.query(`
      ALTER TABLE "subject"
        DROP CONSTRAINT "FK_subject_course_institution",
        DROP COLUMN "course_id"
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // The old schema requires one course per subject and unique active names within each course.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT s.id FROM "subject" s
          LEFT JOIN "course_subject" cs ON cs.subject_id = s.id
          GROUP BY s.id HAVING COUNT(cs.course_id) <> 1
        ) THEN
          RAISE EXCEPTION 'Cannot revert shared subjects: every subject must belong to exactly one course';
        END IF;
        IF EXISTS (
          SELECT 1 FROM "subject" s
          JOIN "course_subject" cs ON cs.subject_id = s.id
          WHERE s.deleted_at IS NULL
          GROUP BY cs.course_id, LOWER(s.name)
          HAVING COUNT(*) > 1
        ) THEN
          RAISE EXCEPTION 'Cannot revert shared subjects: resolve duplicate active subject names within each course first';
        END IF;
      END $$;
    `)

    await queryRunner.query(`ALTER TABLE "subject" ADD COLUMN "course_id" uuid`)
    await queryRunner.query(`
      UPDATE "subject" s SET course_id = cs.course_id
      FROM "course_subject" cs WHERE cs.subject_id = s.id AND cs.institution_id = s.institution_id
    `)
    await queryRunner.query(`
      ALTER TABLE "subject"
        ALTER COLUMN "course_id" SET NOT NULL,
        ADD CONSTRAINT "FK_subject_course_institution"
          FOREIGN KEY ("course_id", "institution_id") REFERENCES "course" ("id", "institution_id")
    `)
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_subject_active_course_name"
      ON "subject" ("course_id", LOWER("name")) WHERE "deleted_at" IS NULL
    `)
    await queryRunner.query(`
      CREATE INDEX "IDX_subject_course_institution" ON "subject" ("course_id", "institution_id")
    `)

    // Memberships are now preserved in subject.course_id; restore the empty junction table.
    await queryRunner.query(`DELETE FROM "course_subject"`)
  }
}
