import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddAuth0IdToUserTable1783117434217 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE users ADD COLUMN auth0_user_id varchar(50);
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE users
            DROP COLUMN auth0_user_id;
    `)
  }
}
