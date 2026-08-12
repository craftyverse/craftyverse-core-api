import { TimestampEntity } from '@/models/timestamp.model'
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm'

@Entity({ name: 'location' })
export class LocationEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'address_line_1', type: 'varchar', length: 500, nullable: true })
  addressLine1?: string

  @Column({ name: 'address_line_2', type: 'varchar', length: 500, nullable: true })
  addressLine2?: string

  @Column({ name: 'city', type: 'varchar', length: 50, nullable: false })
  city!: string

  @Column({ name: 'state', type: 'varchar', length: 50, nullable: false })
  state!: string

  @Column({ name: 'country', type: 'varchar', length: 50, nullable: false })
  country!: string

  @Column({ name: 'timezone', type: 'text', nullable: false })
  timezone!: string
}
