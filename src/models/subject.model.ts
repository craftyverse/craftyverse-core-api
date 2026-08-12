import { CourseEntity } from '@/models/course.model'
import { InstitutionEntity } from '@/models/institution.model'
import { TimestampEntity } from '@/models/timestamp.model'
import { UserEntity } from '@/models/users.model'
import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

@Entity({ name: 'subject' })
@Index('UQ_subject_active_course_name', { synchronize: false })
@Index('IDX_subject_course_institution', ['courseId', 'institutionId'])
export class SubjectEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Index('IDX_subject_institution_id')
  @Column({ name: 'institution_id', type: 'uuid', nullable: false })
  institutionId!: string

  @ManyToOne(() => InstitutionEntity, { nullable: false })
  @JoinColumn({ name: 'institution_id', referencedColumnName: 'id' })
  institution!: InstitutionEntity

  @Column({ name: 'course_id', type: 'uuid', nullable: false })
  courseId!: string

  @ManyToOne(() => CourseEntity, { nullable: false })
  @JoinColumn([
    { name: 'course_id', referencedColumnName: 'id' },
    { name: 'institution_id', referencedColumnName: 'institutionId' },
  ])
  course!: CourseEntity

  @Index('IDX_subject_created_by')
  @Column({ name: 'created_by', type: 'uuid', nullable: false })
  createdById!: string

  @ManyToOne(() => UserEntity, { nullable: false })
  @JoinColumn({ name: 'created_by', referencedColumnName: 'id' })
  createdBy!: UserEntity

  @Column({ name: 'type', type: 'varchar', length: 20, nullable: false })
  type!: string

  @Column({ name: 'name', type: 'varchar', length: 256, nullable: false })
  name!: string

  @Column({ name: 'code', type: 'varchar', length: 10, nullable: false })
  code!: string

  @Column({ name: 'abbreviated_name', type: 'varchar', length: 256, nullable: true })
  abbreviatedName?: string

  @Column({ name: 'description', type: 'text', nullable: true })
  description?: string

  @Column({ name: 'theme_color', type: 'varchar', length: 9, nullable: true })
  themeColor?: string

  @Column({ name: 'brand_image_asset_id', type: 'varchar', length: 256, nullable: true })
  brandImageAssetId?: string

  @Index('IDX_subject_coordinator_id')
  @Column({ name: 'coordinator_id', type: 'uuid', nullable: true })
  coordinatorId?: string

  @ManyToOne(() => UserEntity, { nullable: true })
  @JoinColumn({ name: 'coordinator_id', referencedColumnName: 'id' })
  coordinator?: UserEntity

  @Column({ name: 'status', type: 'varchar', length: 50, nullable: false })
  status!: string
}
