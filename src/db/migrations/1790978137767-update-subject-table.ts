import type { MigrationInterface, QueryRunner } from 'typeorm'

export class UpdateSubjectTable1790978137767 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE subject
            ADD COLUMN academic_level varchar(50),
            ADD COLUMN year_levels smallint[],
            ADD COLUMN credit_points smallint,
            ADD COLUMN estimated_study_hours smallint,
            ADD COLUMN prior_knowledge text,
            ALTER COLUMN code TYPE varchar(32),
            ADD CONSTRAINT "CHK_subject_credit_points"
                CHECK (credit_points >= 0),
            ADD CONSTRAINT "CHK_subject_estimated_study_hours"
                CHECK (estimated_study_hours >= 0);
    `)

    await queryRunner.query(`
        CREATE UNIQUE INDEX "UQ_subject_active_institution_code"
            ON subject (institution_id, LOWER(BTRIM(code)))
            WHERE deleted_at IS NULL;
    `)

    await queryRunner.query(`
        ALTER TABLE subject
            DROP COLUMN coordinator_id;
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Coordinator assignments removed by up cannot be recovered.
    await queryRunner.query(`
        ALTER TABLE subject
            ADD COLUMN coordinator_id uuid REFERENCES users(id);
    `)

    await queryRunner.query(`
        CREATE INDEX "IDX_subject_coordinator_id"
            ON subject (coordinator_id);
    `)

    await queryRunner.query(`
        DROP INDEX "UQ_subject_active_institution_code";
    `)

    await queryRunner.query(`
        ALTER TABLE subject
            DROP CONSTRAINT "CHK_subject_credit_points",
            DROP CONSTRAINT "CHK_subject_estimated_study_hours",
            DROP COLUMN academic_level,
            DROP COLUMN year_levels,
            DROP COLUMN credit_points,
            DROP COLUMN estimated_study_hours,
            DROP COLUMN prior_knowledge,
            ALTER COLUMN code TYPE varchar(10);
    `)
  }
}
