import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateFacultyTable1786083675964 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        CREATE TABLE "faculty" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            "institution_id" uuid NOT NULL REFERENCES institution(id),
            "created_by" uuid NOT NULL REFERENCES users(id),
            type varchar(20) NOT NULL,
            name varchar(256) NOT NULL,
            code varchar(10) NOT NULL,
            description text,
            status varchar(50) NOT NULL,
            "created_at" timestamp NOT NULL DEFAULT now(),
            "updated_at" timestamp NOT NULL DEFAULT now(),
            "deleted_at" timestamp
        );
    `)

    await queryRunner.query(`
        CREATE UNIQUE INDEX "UQ_faculty_active_institution_name"
        ON "faculty" ("institution_id", LOWER("name"))
        WHERE "deleted_at" IS NULL;
    `)

    await queryRunner.query(`
        ALTER TABLE "faculty"
        ADD CONSTRAINT "UQ_faculty_id_institution_id"
        UNIQUE ("id", "institution_id");
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_faculty_institution_id"
        ON "faculty" ("institution_id");
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_faculty_created_by"
        ON "faculty" ("created_by");
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        DROP TABLE "faculty";
    `)
  }
}
