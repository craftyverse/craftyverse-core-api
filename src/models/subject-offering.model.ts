import { AcademicPeriodEntity } from '@/models/academic-period.model'
import { InstitutionEntity } from '@/models/institution.model'
import { SubjectOfferingEnrolmentEntity } from '@/models/subject-offering-enrolment.model'
import { SubjectOfferingStaffEntity } from '@/models/subject-offering-staff.model'
import { SubjectEntity } from '@/models/subject.model'
import { TimestampEntity } from '@/models/timestamp.model'
import type { CommonTypes } from '@craftyverse/types'
import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, Unique } from 'typeorm'

@Entity({ name: 'subject_offering' })
@Unique('UQ_subject_offering_id_institution_id', ['id', 'institutionId'])
@Unique('UQ_subject_offering_id_subject_id', ['id', 'subjectId'])
@Index('IDX_subject_offering_subject_institution', ['subjectId', 'institutionId'])
@Index('IDX_subject_offering_period_institution', ['academicPeriodId', 'institutionId'])
@Index('UQ_subject_offering_active_institution_code', {
  synchronize: false,
})
export class SubjectOfferingEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'institution_id', type: 'uuid', nullable: false })
  institutionId!: string

  @ManyToOne(() => InstitutionEntity, { nullable: false })
  @JoinColumn({ name: 'institution_id', referencedColumnName: 'id' })
  institution!: InstitutionEntity

  @Column({ name: 'subject_id', type: 'uuid', nullable: false })
  subjectId!: string

  @Column({ name: 'academic_period_id', type: 'uuid', nullable: false })
  academicPeriodId!: string

  @Column({ name: 'code', type: 'varchar', length: 32, nullable: false })
  code!: string

  @Column({ name: 'status', type: 'varchar', length: 50, nullable: false })
  status!: CommonTypes.SubjectOffering['status']

  @OneToMany(() => SubjectOfferingStaffEntity, (staff) => staff.subjectOffering)
  staff!: SubjectOfferingStaffEntity[]

  @OneToMany(() => SubjectOfferingEnrolmentEntity, (enrolment) => enrolment.subjectOffering)
  enrolments!: SubjectOfferingEnrolmentEntity[]

  @ManyToOne(() => SubjectEntity, (subject) => subject.offerings, { nullable: false })
  @JoinColumn([
    {
      name: 'subject_id',
      referencedColumnName: 'id',
      foreignKeyConstraintName: 'FK_subject_offering_subject_institution',
    },
    {
      name: 'institution_id',
      referencedColumnName: 'institutionId',
      foreignKeyConstraintName: 'FK_subject_offering_subject_institution',
    },
  ])
  subject!: SubjectEntity

  @ManyToOne(() => AcademicPeriodEntity, { nullable: false })
  @JoinColumn([
    {
      name: 'academic_period_id',
      referencedColumnName: 'id',
      foreignKeyConstraintName: 'FK_subject_offering_period_institution',
    },
    {
      name: 'institution_id',
      referencedColumnName: 'institutionId',
      foreignKeyConstraintName: 'FK_subject_offering_period_institution',
    },
  ])
  academicPeriod!: AcademicPeriodEntity

  @Column({ name: 'delivery_mode', type: 'varchar', length: 20, nullable: false })
  deliveryMode!: CommonTypes.SubjectOffering['deliveryMode']
}
