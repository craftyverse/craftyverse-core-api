import { SubjectOfferingEntity } from '@/models/subject-offering.model'
import { SubjectEntity } from '@/models/subject.model'
import { TimestampEntity } from '@/models/timestamp.model'
import { UserEntity } from '@/models/users.model'
import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

@Entity({ name: 'resource' })
// The migration owns the descending sort order of these indexes.
@Index('IDX_resource_subject_created', { synchronize: false })
@Index('IDX_resource_owner_created', { synchronize: false })
@Index('IDX_resource_subject_offering', ['subjectId', 'subjectOfferingId'])
@Check('CHK_resource_title', 'length(btrim(title)) > 0')
@Check('CHK_resource_visibility', "visibility IN ('public', 'private')")
@Check('CHK_resource_size_bytes', 'size_bytes >= 0')
@Check('CHK_resource_processing_generation', 'processing_generation >= 0')
@Check('CHK_resource_metadata', "jsonb_typeof(metadata) = 'object'")
export class ResourceEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'subject_id', type: 'uuid', nullable: false })
  subjectId!: string

  @ManyToOne(() => SubjectEntity, { nullable: false })
  @JoinColumn({ name: 'subject_id', referencedColumnName: 'id' })
  subject!: SubjectEntity

  @Column({ name: 'subject_offering_id', type: 'uuid', nullable: true })
  subjectOfferingId?: string

  @ManyToOne(() => SubjectOfferingEntity, { nullable: true })
  @JoinColumn([
    {
      name: 'subject_offering_id',
      referencedColumnName: 'id',
      foreignKeyConstraintName: 'FK_resource_offering_subject',
    },
    {
      name: 'subject_id',
      referencedColumnName: 'subjectId',
      foreignKeyConstraintName: 'FK_resource_offering_subject',
    },
  ])
  subjectOffering?: SubjectOfferingEntity

  @Column({ name: 'owner_user_id', type: 'uuid', nullable: false })
  ownerUserId!: string

  @ManyToOne(() => UserEntity, { nullable: false })
  @JoinColumn({ name: 'owner_user_id', referencedColumnName: 'id' })
  ownerUser!: UserEntity

  @Column({ name: 'title', type: 'varchar', length: 256, nullable: false })
  title!: string

  @Column({ name: 'description', type: 'text', nullable: true })
  description?: string

  @Column({ name: 'resource_type', type: 'varchar', length: 50, nullable: false })
  resourceType!: string

  @Column({ name: 'visibility', type: 'varchar', length: 10, nullable: false, default: 'private' })
  visibility!: 'public' | 'private'

  @Column({ name: 'status', type: 'varchar', length: 20, nullable: false })
  status!: string

  @Column({ name: 'storage_key', type: 'text', nullable: true })
  storageKey?: string

  @Column({ name: 'original_filename', type: 'text', nullable: true })
  originalFilename?: string

  @Column({ name: 'mime_type', type: 'varchar', length: 256, nullable: true })
  mimeType?: string

  // PostgreSQL bigint values are returned as strings to preserve precision.
  @Column({ name: 'size_bytes', type: 'bigint', nullable: true })
  sizeBytes?: string

  @Column({ name: 'source_url', type: 'text', nullable: true })
  sourceUrl?: string

  @Column({ name: 'content_hash', type: 'varchar', length: 64, nullable: true })
  contentHash?: string

  @Column({ name: 'processing_status', type: 'varchar', length: 20, nullable: false })
  processingStatus!: string

  @Column({ name: 'processing_generation', type: 'integer', nullable: false, default: 0 })
  processingGeneration!: number

  @Column({ name: 'processed_at', type: 'timestamptz', nullable: true })
  processedAt?: Date

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata?: Record<string, unknown>
}
