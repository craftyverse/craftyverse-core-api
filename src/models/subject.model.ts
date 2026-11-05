import { CourseSubjectEntity } from '@/models/course-subject.model'
import { FacultyEntity } from '@/models/faculty.model'
import { InstitutionEntity } from '@/models/institution.model'
import { ResourceEntity } from '@/models/resource.model'
import { SubjectOfferingEntity } from '@/models/subject-offering.model'
import { TimestampEntity } from '@/models/timestamp.model'
import { UserEntity } from '@/models/users.model'
import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, Unique } from 'typeorm'

@Entity({ name: 'subject' })
@Unique('UQ_subject_id_institution_id', ['id', 'institutionId'])
export class SubjectEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Index('IDX_subject_institution_id')
  @Column({ name: 'institution_id', type: 'uuid', nullable: false })
  institutionId!: string

  @ManyToOne(() => InstitutionEntity, { nullable: false })
  @JoinColumn({ name: 'institution_id', referencedColumnName: 'id' })
  institution!: InstitutionEntity

  @OneToMany(() => CourseSubjectEntity, (membership) => membership.subject)
  courseSubjects!: CourseSubjectEntity[]

  @Index('IDX_subject_created_by')
  @Column({ name: 'created_by', type: 'uuid', nullable: false })
  createdById!: string

  @ManyToOne(() => UserEntity, { nullable: false })
  @JoinColumn({ name: 'created_by', referencedColumnName: 'id' })
  createdBy!: UserEntity

  @Column({ name: 'owning_faculty_id', type: 'uuid', nullable: true })
  owningFacultyId?: string

  @ManyToOne(() => FacultyEntity, { nullable: true })
  @JoinColumn([
    {
      name: 'owning_faculty_id',
      referencedColumnName: 'id',
      foreignKeyConstraintName: 'owning_faculty_institution_fk',
    },
    {
      name: 'institution_id',
      referencedColumnName: 'institutionId',
      foreignKeyConstraintName: 'owning_faculty_institution_fk',
    },
  ])
  owningFaculty?: FacultyEntity

  @OneToMany(() => SubjectOfferingEntity, (offering) => offering.subject)
  offerings!: SubjectOfferingEntity[]

  @OneToMany(() => ResourceEntity, (resource) => resource.subject)
  resources!: ResourceEntity[]

  @Column({ name: 'type', type: 'varchar', length: 20, nullable: false })
  type!: string

  @Column({ name: 'name', type: 'varchar', length: 256, nullable: false })
  name!: string

  @Column({ name: 'code', type: 'varchar', length: 32, nullable: false })
  code!: string

  @Column({ name: 'abbreviated_name', type: 'varchar', length: 256, nullable: true })
  abbreviatedName?: string

  @Column({ name: 'description', type: 'text', nullable: true })
  description?: string

  @Column({ name: 'theme_color', type: 'varchar', length: 9, nullable: true })
  themeColor?: string

  @Column({ name: 'brand_image_asset_id', type: 'varchar', length: 256, nullable: true })
  brandImageAssetId?: string

  @Column({ name: 'status', type: 'varchar', length: 50, nullable: false })
  status!: string
}
