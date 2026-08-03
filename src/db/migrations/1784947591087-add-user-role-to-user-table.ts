import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddUserRoleToUserTable1784947591087 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE users ADD COLUMN role varchar(50);
        `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE users
                DROP COLUMN role;
        `)
  }
}
