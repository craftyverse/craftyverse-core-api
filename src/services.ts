import { buildAuthService, type AuthServiceType } from '@/plugins/auth/service'
import { buildEmailService, type EmailServiceType } from '@/plugins/email/service'
import { buildUserService, type UserServiceType } from '@/plugins/user/service'
import type { FastifyBaseLogger, FastifyInstance, FastifyRequest } from 'fastify'

export type ServiceFactories = {
  auth: (logger: FastifyBaseLogger) => AuthServiceType
  user: (logger: FastifyBaseLogger) => UserServiceType
  email: (logger: FastifyBaseLogger) => EmailServiceType
}

export type ServiceOverrides = Partial<ServiceFactories>

export type RequestServices = {
  auth: AuthServiceType
  user: UserServiceType
  email: EmailServiceType
}

const buildServiceFactories = (overrides: ServiceOverrides = {}): ServiceFactories => ({
  auth: buildAuthService,
  user: buildUserService,
  email: buildEmailService,
  ...overrides,
})

export const decorateServices = (app: FastifyInstance, overrides?: ServiceOverrides) => {
  app.decorate('services', buildServiceFactories(overrides))
}

export const getRequestServices = (request: FastifyRequest): RequestServices => ({
  auth: request.server.services.auth(request.log),
  user: request.server.services.user(request.log),
  email: request.server.services.email(request.log),
})
