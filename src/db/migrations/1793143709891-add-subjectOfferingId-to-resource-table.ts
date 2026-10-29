import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddSubjectOfferingIdToResourceTable1793143709891 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE "resource"
            ADD COLUMN "subject_offering_id" uuid;
    `)

    await queryRunner.query(`
        ALTER TABLE "subject_offering"
            ADD CONSTRAINT "UQ_subject_offering_id_subject_id"
            UNIQUE ("id", "subject_id");
      `)

    await queryRunner.query(`
        ALTER TABLE "resource"
            ADD CONSTRAINT "FK_resource_offering_subject"
            FOREIGN KEY ("subject_offering_id", "subject_id")
            REFERENCES "subject_offering" ("id", "subject_id");
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_resource_subject_offering"
        ON "resource" ("subject_id", "subject_offering_id");
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        DROP INDEX "IDX_resource_subject_offering";

        ALTER TABLE "resource"
        DROP CONSTRAINT "FK_resource_offering_subject";
  
        ALTER TABLE "resource"
        DROP COLUMN "subject_offering_id";
  
        ALTER TABLE "subject_offering"
        DROP CONSTRAINT "UQ_subject_offering_id_subject_id";
    `)
  }
}
