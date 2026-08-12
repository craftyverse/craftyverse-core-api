import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateInstitutionMemberTable1786080622637 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        CREATE TABLE "institution_memeber" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            "institution_id" uuid NOT NULL REFERENCES institution(id),
            "user_id" uuid NOT NULL REFERENCES users(id),
            role varchar(20) NOT NULL,
            "created_at" timestamp NOT NULL DEFAULT now(),
            "updated_at" timestamp NOT NULL DEFAULT now(),
            "deleted_at" timestamp
        );
    `)

    await queryRunner.query(`
        CREATE UNIQUE INDEX "UQ_institution_member_active"
        ON "institution_memeber" ("institution_id", "user_id")
        WHERE "deleted_at" IS NULL;
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_institution_member_institution_id"
        ON "institution_memeber" ("institution_id");
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_institution_member_user_id"
        ON "institution_memeber" ("user_id");
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        DROP TABLE "institution_memeber";
    `)
  }
}
