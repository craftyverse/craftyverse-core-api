import { TimestampEntity } from '@/models/timestamp.model'
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm'

@Entity({ name: 'users' })
export class UserEntity extends TimestampEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'auth0_user_id', type: 'varchar', length: 50, nullable: true })
  auth0UserId?: string | null

  @Column({ type: 'text', unique: true })
  email!: string

  @Column({ name: 'first_name', type: 'varchar', length: 50, nullable: false })
  firstName!: string

  @Column({ name: 'last_name', type: 'varchar', length: 50, nullable: false })
  lastName!: string

  @Column({ name: 'status', type: 'varchar', length: 20, nullable: true })
  status?: string | null

  @Column({ name: 'otp_hash', type: 'text', nullable: true })
  otpHash?: string | null

  @Column({ name: 'otp_hash_expiration', type: 'timestamp', nullable: true })
  otpHashExpiration?: string | null

  @Column({ name: 'otp_attempts', type: 'integer', default: 0 })
  otpAttempts!: number

  @Column({ name: 'otp_last_sent_at', type: 'timestamp', nullable: true })
  otpLastSentAt?: string | null

  @Column({ name: 'role', type: 'varchar', nullable: true })
  role?: string | null
}
