import { type MigrationInterface, type QueryRunner } from 'typeorm'

export class AddAdditionalOptFieldsToUserTable1782371812584 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE users
            ADD COLUMN otp_attempts integer NOT NULL DEFAULT 0,
            ADD COLUMN otp_last_sent_at timestamp NULL;
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE users
            DROP COLUMN otp_last_sent_at,
            DROP COLUMN otp_attempts;
    `)
  }
}
