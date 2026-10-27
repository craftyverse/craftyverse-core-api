import type { MigrationInterface, QueryRunner } from 'typeorm'

export class RenameSubjectCollectionTable1792558708629 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "subject-collection" RENAME TO "subject_collection";`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "subject_collection" RENAME TO "subject-collection";`)
  }
}
