import type { MigrationInterface, QueryRunner } from 'typeorm'

export class BackfillFacultyIconAndColorKeys1790721581650 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "faculty" AS faculty
      SET
        "icon_key" = COALESCE(faculty."icon_key", faculty_theme."icon_key"),
        "color_key" = COALESCE(faculty."color_key", faculty_theme."color_key")
      FROM (
        VALUES
          ('Faculty of Science', 'flask', '#3662E3'),
          ('Faculty of Engineering', 'gears', '#4D5562'),
          ('Medicine and Health', 'stethoscope', '#CF364C'),
          ('Arts and Social Sciences', 'palette', '#883AE1'),
          ('Business School', 'briefcase', '#4E46DD'),
          ('Sydney Law School', 'gavel', '#CC7C2E'),
          ('Architecture, Design and Planning', 'compass-drafting', '#43946C'),
          ('Conservatory of Music', 'music', '#E14F62')
      ) AS faculty_theme("name", "icon_key", "color_key")
      WHERE faculty."institution_id" = '968651a7-2c8b-4d65-953b-03cf5d83d115'
        AND LOWER(BTRIM(faculty."name")) = LOWER(faculty_theme."name")
        AND (faculty."icon_key" IS NULL OR faculty."color_key" IS NULL);
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "faculty" AS faculty
      SET
        "icon_key" = CASE
          WHEN faculty."icon_key" = faculty_theme."icon_key" THEN NULL
          ELSE faculty."icon_key"
        END,
        "color_key" = CASE
          WHEN faculty."color_key" = faculty_theme."color_key" THEN NULL
          ELSE faculty."color_key"
        END
      FROM (
        VALUES
          ('Faculty of Science', 'flask', '#3662E3'),
          ('Faculty of Engineering', 'gears', '#4D5562'),
          ('Medicine and Health', 'stethoscope', '#CF364C'),
          ('Arts and Social Sciences', 'palette', '#883AE1'),
          ('Business School', 'briefcase', '#4E46DD'),
          ('Sydney Law School', 'gavel', '#CC7C2E'),
          ('Architecture, Design and Planning', 'compass-drafting', '#43946C'),
          ('Conservatory of Music', 'music', '#E14F62')
      ) AS faculty_theme("name", "icon_key", "color_key")
      WHERE faculty."institution_id" = '968651a7-2c8b-4d65-953b-03cf5d83d115'
        AND LOWER(BTRIM(faculty."name")) = LOWER(faculty_theme."name")
        AND (
          faculty."icon_key" = faculty_theme."icon_key"
          OR faculty."color_key" = faculty_theme."color_key"
        );
    `)
  }
}
