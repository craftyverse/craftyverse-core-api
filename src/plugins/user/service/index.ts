import { createUserService } from '@/plugins/user/service/user.service'
import type { FastifyBaseLogger } from 'fastify'

export type { UserServiceType } from '@/plugins/user/service/user.service'

export const buildUserService = (logger: FastifyBaseLogger) => createUserService(logger)
