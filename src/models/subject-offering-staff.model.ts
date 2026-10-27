import { InstitutionEntity } from '@/models/institution.model'
import { SubjectOfferingEntity } from '@/models/subject-offering.model'
import { TimestampEntity } from '@/models/timestamp.model'
import { UserEntity } from '@/models/users.model'
import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

@Entity({ name: 'subject_offering_staff' })
@Index('UQ_subject_offering_staff_active_offering_user', ['subjectOfferingId', 'userId'], {
  unique: true,
  where: '"deleted_at" IS NULL',
})
export class SubjectOfferingStaffEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'institution_id', type: 'uuid', nullable: false })
  institutionId!: string

  @ManyToOne(() => InstitutionEntity, { nullable: false })
  @JoinColumn({ name: 'institution_id', referencedColumnName: 'id' })
  institution!: InstitutionEntity

  @Column({ name: 'subject_offering_id', type: 'uuid', nullable: false })
  subjectOfferingId!: string

  @ManyToOne(() => SubjectOfferingEntity, (offering) => offering.staff, { nullable: false })
  @JoinColumn([
    {
      name: 'subject_offering_id',
      referencedColumnName: 'id',
      foreignKeyConstraintName: 'FK_subject_offering_staff_offering_institution',
    },
    {
      name: 'institution_id',
      referencedColumnName: 'institutionId',
      foreignKeyConstraintName: 'FK_subject_offering_staff_offering_institution',
    },
  ])
  subjectOffering!: SubjectOfferingEntity

  @Column({ name: 'user_id', type: 'uuid', nullable: false })
  userId!: string

  @ManyToOne(() => UserEntity, { nullable: false })
  @JoinColumn({ name: 'user_id', referencedColumnName: 'id' })
  user!: UserEntity

  @Column({ name: 'role', type: 'varchar', length: 50, nullable: false })
  role!: string
}
