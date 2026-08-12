import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateUserTable1781159177933 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`)
    await queryRunner.query(`
        CREATE TABLE "users" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            "email" text NOT NULL,
            "first_name" varchar(50) NOT NULL,
            "last_name" varchar(50) NOT NUll,
            "status" varchar(20),
            "otp_hash" text,
            "otp_hash_expiration" timestamp,
            "created_at" timestamp NOT NULL DEFAULT now(),
            "updated_at" timestamp NOT NULL DEFAULT now(),
            "deleted_at" timestamp
        )
    `)

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_users_email_case_insensitive"
      ON "users" (LOWER("email"));
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "users"`)
  }
}
