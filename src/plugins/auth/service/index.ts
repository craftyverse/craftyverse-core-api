import { config } from '@/config/env'
import { createAuthService } from '@/plugins/auth/service/auth.service'
import { buildEmailService } from '@/plugins/email/service'
import { AuthenticationClient, ManagementClient } from 'auth0'
import type { FastifyBaseLogger } from 'fastify'

const buildAuth0Client = () =>
  new ManagementClient({
    domain: config.users.auth0.domain,
    clientId: config.users.auth0.clientId,
    clientSecret: config.users.auth0.clientSecret,
    audience: `https://${config.users.auth0.domain}/api/v2/`,
  })

// Retain the SDK's signing-key cache across request-scoped auth services.
let authenticationClient: AuthenticationClient | undefined

const buildAuthenticationClient = () =>
  (authenticationClient ??= new AuthenticationClient({
    domain: config.users.auth0.domain,
    clientId: config.users.auth0.clientId,
    clientSecret: config.users.auth0.clientSecret,
    timeoutDuration: 10_000,
  }))

export const buildAuthService = (logger: FastifyBaseLogger) =>
  createAuthService(buildAuth0Client(), buildAuthenticationClient(), logger, buildEmailService(logger))

export type { AuthServiceType } from '@/plugins/auth/service/auth.service'
