import { config } from '@/config/env'
import { createAuthService } from '@/plugins/auth/service/auth.service'
import { buildEmailService } from '@/plugins/email/service'
import { ManagementClient } from 'auth0'
import type { FastifyBaseLogger } from 'fastify'

const buildAuth0Client = () =>
  new ManagementClient({
    domain: config.users.auth0.domain,
    clientId: config.users.auth0.clientId,
    clientSecret: config.users.auth0.clientSecret,
    audience: `https://${config.users.auth0.domain}/api/v2/`,
  })

export const buildAuthService = (logger: FastifyBaseLogger) =>
  createAuthService(buildAuth0Client(), logger, buildEmailService(logger))

export type { AuthServiceType } from '@/plugins/auth/service/auth.service'
