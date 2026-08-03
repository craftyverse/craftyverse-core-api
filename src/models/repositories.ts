import { AppDataSource } from '@/db/data-source'
import type { UserEntity } from '@/models/users.model'

export const userRepository = AppDataSource.getRepository<UserEntity>('UserEntity')
