import { InstitutionEntity } from '@/models/institution.model'
import { TimestampEntity } from '@/models/timestamp.model'
import { UserEntity } from '@/models/users.model'
import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

@Entity({ name: 'institution_member' })
@Index('UQ_institution_member_active', ['institutionId', 'userId'], {
  unique: true,
  where: '"deleted_at" IS NULL',
})
export class InstitutionMemberEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Index('IDX_institution_member_institution_id')
  @Column({ name: 'institution_id', type: 'uuid', nullable: false })
  institutionId!: string

  @ManyToOne(() => InstitutionEntity, { nullable: false })
  @JoinColumn({ name: 'institution_id', referencedColumnName: 'id' })
  institution!: InstitutionEntity

  @Index('IDX_institution_member_user_id')
  @Column({ name: 'user_id', type: 'uuid', nullable: false })
  userId!: string

  @ManyToOne(() => UserEntity, { nullable: false })
  @JoinColumn({ name: 'user_id', referencedColumnName: 'id' })
  user!: UserEntity

  @Column({ name: 'role', type: 'varchar', length: 20, nullable: false })
  role!: string
}
