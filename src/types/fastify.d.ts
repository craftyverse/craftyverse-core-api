import type { ServiceFactories } from '@/app'
import 'fastify'
import type { FastifySchema } from 'fastify'

declare global {
  type RouteSchema = FastifySchema & {
    description?: string
    tags?: string[]
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    services: ServiceFactories
  }

  interface FastifyContextConfig {
    requiresAccessToken?: boolean
  }

  interface RouteShorthandOptions {
    requiresAccessToken?: boolean
  }
}
