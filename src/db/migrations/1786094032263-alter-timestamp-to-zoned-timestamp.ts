import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AlterTimestampToZonedTimestamp1786094032263 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ALTER COLUMN "otp_hash_expiration" TYPE timestamptz USING "otp_hash_expiration" AT TIME ZONE 'UTC',
        ALTER COLUMN "otp_last_sent_at" TYPE timestamptz USING "otp_last_sent_at" AT TIME ZONE 'UTC',
        ALTER COLUMN "created_at" TYPE timestamptz USING "created_at" AT TIME ZONE 'UTC',
        ALTER COLUMN "updated_at" TYPE timestamptz USING "updated_at" AT TIME ZONE 'UTC',
        ALTER COLUMN "deleted_at" TYPE timestamptz USING "deleted_at" AT TIME ZONE 'UTC';
    `)

    for (const table of ['location', 'institution', 'institution_memeber', 'faculty', 'course', 'subject']) {
      await queryRunner.query(`
        ALTER TABLE "${table}"
          ALTER COLUMN "created_at" TYPE timestamptz USING "created_at" AT TIME ZONE 'UTC',
          ALTER COLUMN "updated_at" TYPE timestamptz USING "updated_at" AT TIME ZONE 'UTC',
          ALTER COLUMN "deleted_at" TYPE timestamptz USING "deleted_at" AT TIME ZONE 'UTC';
      `)
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ALTER COLUMN "otp_hash_expiration" TYPE timestamp USING "otp_hash_expiration" AT TIME ZONE 'UTC',
        ALTER COLUMN "otp_last_sent_at" TYPE timestamp USING "otp_last_sent_at" AT TIME ZONE 'UTC',
        ALTER COLUMN "created_at" TYPE timestamp USING "created_at" AT TIME ZONE 'UTC',
        ALTER COLUMN "updated_at" TYPE timestamp USING "updated_at" AT TIME ZONE 'UTC',
        ALTER COLUMN "deleted_at" TYPE timestamp USING "deleted_at" AT TIME ZONE 'UTC';
    `)

    for (const table of ['location', 'institution', 'institution_memeber', 'faculty', 'course', 'subject']) {
      await queryRunner.query(`
        ALTER TABLE "${table}"
          ALTER COLUMN "created_at" TYPE timestamp USING "created_at" AT TIME ZONE 'UTC',
          ALTER COLUMN "updated_at" TYPE timestamp USING "updated_at" AT TIME ZONE 'UTC',
          ALTER COLUMN "deleted_at" TYPE timestamp USING "deleted_at" AT TIME ZONE 'UTC';
      `)
    }
  }
}
