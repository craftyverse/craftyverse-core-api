import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateInstitutionTable1786066217570 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        CREATE TABLE "institution" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            name varchar(256) NOT NULL,
            type varchar(50) NOT NULL,
            "location_id" uuid NOT NULL REFERENCES location(id),
            website varchar(512),
            domain varchar(256),
            logo_asset_id varchar(256),
            brand_image_asset_id varchar(256),
            primary_brand_color varchar(9),
            secondary_brand_color varchar(9),
            status varchar(50) NOT NULL,
            "created_at" timestamp NOT NULL DEFAULT now(),
            "updated_at" timestamp NOT NULL DEFAULT now(),
            "deleted_at" timestamp
        );
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_institution_location_id"
        ON "institution" ("location_id");
    `)

    await queryRunner.query(`
        CREATE UNIQUE INDEX "UQ_institution_active_location_name"
        ON "institution" ("location_id", LOWER("name"))
        WHERE "deleted_at" IS NULL AND "location_id" IS NOT NULL;
    `)

    await queryRunner.query(`
        CREATE UNIQUE INDEX "UQ_institution_active_domain"
        ON "institution" (LOWER("domain"))
        WHERE "deleted_at" IS NULL AND "domain" IS NOT NULL;
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        DROP TABLE "institution";
    `)
  }
}
