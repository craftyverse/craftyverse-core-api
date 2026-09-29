import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateResourceTable1790588345030 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "resource" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "subject_id" uuid NOT NULL REFERENCES subject(id),
        "owner_user_id" uuid NOT NULL REFERENCES users(id),
        "title" varchar(256) NOT NULL,
        "description" text,
        "resource_type" varchar(50) NOT NULL,
        "visibility" varchar(10) NOT NULL DEFAULT 'private',
        "status" varchar(20) NOT NULL,
        "storage_key" text,
        "original_filename" text,
        "mime_type" varchar(256),
        "size_bytes" bigint,
        "source_url" text,
        "content_hash" varchar(64),
        "processing_status" varchar(20) NOT NULL,
        "processing_generation" integer NOT NULL DEFAULT 0,
        "processed_at" timestamptz,
        "metadata" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "deleted_at" timestamptz
      );
    `)

    await queryRunner.query(`
      ALTER TABLE "resource"
        ADD CONSTRAINT "CHK_resource_title"
          CHECK (length(btrim(title)) > 0),

        ADD CONSTRAINT "CHK_resource_visibility"
          CHECK (visibility IN ('public', 'private')),

        ADD CONSTRAINT "CHK_resource_size_bytes"
          CHECK (size_bytes >= 0),

        ADD CONSTRAINT "CHK_resource_processing_generation"
          CHECK (processing_generation >= 0),

        ADD CONSTRAINT "CHK_resource_metadata"
          CHECK (jsonb_typeof(metadata) = 'object');
    `)

    await queryRunner.query(`
      CREATE INDEX "IDX_resource_subject_created"
      ON "resource" ("subject_id", "created_at" DESC, "id" DESC)
    `)

    await queryRunner.query(`
      CREATE INDEX "IDX_resource_owner_created"
      ON "resource" ("owner_user_id", "created_at" DESC, "id" DESC)
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "resource"`)
  }
}
