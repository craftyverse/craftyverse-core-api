import { CourseSubjectEntity } from '@/models/course-subject.model'
import { FacultyEntity } from '@/models/faculty.model'
import { InstitutionEntity } from '@/models/institution.model'
import { TimestampEntity } from '@/models/timestamp.model'
import { UserEntity } from '@/models/users.model'
import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, Unique } from 'typeorm'

@Entity({ name: 'course' })
@Index('UQ_course_active_faculty_name', { synchronize: false })
@Unique('UQ_course_id_institution_id', ['id', 'institutionId'])
@Index('IDX_course_faculty_institution', ['facultyId', 'institutionId'])
export class CourseEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Index('IDX_course_institution_id')
  @Column({ name: 'institution_id', type: 'uuid', nullable: false })
  institutionId!: string

  @ManyToOne(() => InstitutionEntity, { nullable: false })
  @JoinColumn({ name: 'institution_id', referencedColumnName: 'id' })
  institution!: InstitutionEntity

  @Column({ name: 'faculty_id', type: 'uuid', nullable: false })
  facultyId!: string

  @ManyToOne(() => FacultyEntity, { nullable: false })
  @JoinColumn([
    { name: 'faculty_id', referencedColumnName: 'id' },
    { name: 'institution_id', referencedColumnName: 'institutionId' },
  ])
  faculty!: FacultyEntity

  @OneToMany(() => CourseSubjectEntity, (membership) => membership.course)
  courseSubjects!: CourseSubjectEntity[]

  @Index('IDX_course_created_by')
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

  @Column({ name: 'description', type: 'text', nullable: true })
  description?: string

  @Column({ name: 'status', type: 'varchar', length: 50, nullable: false })
  status!: string
}
