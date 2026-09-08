import { LocationEntity } from '@/models/location.model'
import { TimestampEntity } from '@/models/timestamp.model'
import type { CommonTypes } from '@craftyverse/types'
import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

@Entity({ name: 'institution' })
@Index('UQ_institution_active_location_name', { synchronize: false })
@Index('UQ_institution_active_domain', { synchronize: false })
export class InstitutionEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'name', type: 'varchar', length: 256, nullable: false })
  name!: string

  @Column({ name: 'type', type: 'varchar', length: 50, nullable: false })
  type!: CommonTypes.InstitutionType

  @Index('IDX_institution_location_id')
  @Column({ name: 'location_id', type: 'uuid', nullable: false })
  locationId!: string

  @ManyToOne(() => LocationEntity, { nullable: false })
  @JoinColumn({ name: 'location_id', referencedColumnName: 'id' })
  location!: LocationEntity

  @Column({ name: 'website', type: 'varchar', length: 512, nullable: true })
  website?: string

  @Column({ name: 'domain', type: 'varchar', length: 256, nullable: true })
  domain?: string

  @Column({ name: 'logo_asset_id', type: 'varchar', length: 256, nullable: true })
  logoAssetId?: string

  @Column({ name: 'brand_image_asset_id', type: 'varchar', length: 256, nullable: true })
  brandImageAssetId?: string

  @Column({ name: 'primary_brand_color', type: 'varchar', length: 9, nullable: true })
  primaryBrandColor?: string

  @Column({ name: 'secondary_brand_color', type: 'varchar', length: 9, nullable: true })
  secondaryBrandColor?: string

  @Column({ name: 'status', type: 'varchar', length: 50, nullable: false })
  status!: CommonTypes.InstitutionStatus
}
