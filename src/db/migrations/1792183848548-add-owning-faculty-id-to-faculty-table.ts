import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddOwningFacultyIdToFacultyTable1792183848548 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE "subject"
        ADD COLUMN "owning_faculty_id" uuid;
    `)

    await queryRunner.query(`
        ALTER TABLE "subject"
        ADD CONSTRAINT owning_faculty_institution_fk
        FOREIGN KEY ("owning_faculty_id", "institution_id")
        REFERENCES "faculty" ("id", "institution_id");
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE "subject"
        DROP CONSTRAINT owning_faculty_institution_fk;
    `)

    await queryRunner.query(`
        ALTER TABLE "subject"
        DROP COLUMN "owning_faculty_id";
    `)
  }
}
