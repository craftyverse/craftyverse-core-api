import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateSubjectCollectionTable1792558708628 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        CREATE TABLE "subject-collection" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            name varchar(256) NOT NULL,
            description text,
            "institution_id" uuid NOT NULL references institution(id),
            "subject_id" uuid NOT NULL references subject(id),
            "created_by" uuid NOT NULL REFERENCES users(id),
            "created_at" timestamptz NOT NULL DEFAULT now(),
            "updated_at" timestamptz NOT NULL DEFAULT now(),
            "deleted_at" timestamptz
        );
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_subject_collection_active_subject_created"
        ON "subject-collection" (
          "institution_id",
          "subject_id",
          "created_at" DESC,
          "id" DESC
        )
        WHERE "deleted_at" IS NULL;
      `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "subject-collection";`)

    await queryRunner.query(` DROP INDEX "IDX_subject_collection_active_subject_created";`)
  }
}
