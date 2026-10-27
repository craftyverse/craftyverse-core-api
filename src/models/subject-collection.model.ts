import { InstitutionEntity } from '@/models/institution.model'
import { SubjectEntity } from '@/models/subject.model'
import { TimestampEntity } from '@/models/timestamp.model'
import { UserEntity } from '@/models/users.model'
import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

@Entity({ name: 'subject_collection' })
@Index('IDX_subject_collection_active_subject_created', {
  synchronize: false,
})
export class SubjectCollectionEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'name', type: 'varchar', nullable: false, length: 256 })
  name!: string

  @Column({ name: 'description', nullable: true, type: 'text' })
  description?: string

  @Column({ name: 'institution_id', type: 'uuid', nullable: false })
  institutionId!: string

  @ManyToOne(() => InstitutionEntity, { nullable: false })
  @JoinColumn({ name: 'institution_id', referencedColumnName: 'id' })
  institution!: InstitutionEntity

  @Column({ name: 'subject_id', type: 'uuid', nullable: false })
  subjectId!: string

  @ManyToOne(() => SubjectEntity, { nullable: false })
  @JoinColumn({ name: 'subject_id', referencedColumnName: 'id' })
  subject!: SubjectEntity

  @Column({ name: 'created_by', type: 'uuid', nullable: false })
  createdById!: string

  @ManyToOne(() => UserEntity, { nullable: false })
  @JoinColumn({ name: 'created_by', referencedColumnName: 'id' })
  createdBy!: UserEntity
}
