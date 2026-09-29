import { InstitutionEntity } from '@/models/institution.model'
import { TimestampEntity } from '@/models/timestamp.model'
import { UserEntity } from '@/models/users.model'
import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm'

@Entity({ name: 'faculty' })
@Index('UQ_faculty_active_institution_name', { synchronize: false })
@Unique('UQ_faculty_id_institution_id', ['id', 'institutionId'])
export class FacultyEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Index('IDX_faculty_institution_id')
  @Column({ name: 'institution_id', type: 'uuid', nullable: false })
  institutionId!: string

  @ManyToOne(() => InstitutionEntity, { nullable: false })
  @JoinColumn({ name: 'institution_id', referencedColumnName: 'id' })
  institution!: InstitutionEntity

  @Column({ name: 'type', type: 'varchar', length: 20, nullable: false })
  type!: string

  @Column({ name: 'name', type: 'varchar', length: 256, nullable: false })
  name!: string

  @Column({ name: 'code', type: 'varchar', length: 10, nullable: false })
  code!: string

  @Column({ name: 'description', type: 'text', nullable: true })
  description?: string

  @Column({ name: 'icon_key', type: 'varchar', length: 50, nullable: true })
  iconKey?: string

  @Column({ name: 'color_key', type: 'varchar', length: 9, nullable: true })
  colorKey?: string

  @Column({ name: 'status', type: 'varchar', length: 50, nullable: false })
  status!: string

  @Index('IDX_faculty_created_by')
  @Column({ name: 'created_by', type: 'uuid', nullable: false })
  createdById!: string

  @ManyToOne(() => UserEntity, { nullable: false })
  @JoinColumn({ name: 'created_by', referencedColumnName: 'id' })
  createdBy!: UserEntity
}
