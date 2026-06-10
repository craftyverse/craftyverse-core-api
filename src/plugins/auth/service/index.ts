import { config } from '@/config/env'
import { createAuthService } from '@/plugins/auth/service/auth.service'
import { ManagementClient } from 'auth0'
import type { FastifyBaseLogger } from 'fastify'

const auth0Client = new ManagementClient({
  domain: config.users.auth0.domain,
  clientId: config.users.auth0.clientId,
  clientSecret: config.users.auth0.clientSecret,
})

export const buildAuthService = (logger: FastifyBaseLogger) => createAuthService(auth0Client, logger)
