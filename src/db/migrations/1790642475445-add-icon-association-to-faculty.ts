import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddIconAssociationToFaculty1790642475445 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "faculty"
                ADD COLUMN icon_key varchar(50),
                ADD COLUMN color_key varchar(9); 
        `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE "faculty"
            DROP COLUMN icon_key,
            DROP COLUMN color_key;
    `)
  }
}
