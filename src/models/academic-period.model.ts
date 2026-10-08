import { InstitutionEntity } from '@/models/institution.model'
import { TimestampEntity } from '@/models/timestamp.model'
import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm'

@Unique('UQ_academic_period_id_institution_id', ['id', 'institutionId'])
@Check('CHECK_start_on_end_on', '"ends_on" >= "starts_on"')
@Entity({ name: 'academic_period' })
export class AcademicPeriodEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'institution_id', type: 'uuid', nullable: false })
  institutionId!: string

  @ManyToOne(() => InstitutionEntity, { nullable: false })
  @JoinColumn({ name: 'institution_id', referencedColumnName: 'id' })
  institution!: InstitutionEntity

  @Column({ name: 'name', type: 'varchar', length: 256, nullable: false })
  name!: string

  @Column({ name: 'starts_on', type: 'timestamptz', nullable: true })
  startsOn!: Date | null

  @Column({ name: 'ends_on', type: 'timestamptz', nullable: true })
  endsOn!: Date | null
}
