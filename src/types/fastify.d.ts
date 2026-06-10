import 'fastify'

declare module 'fastify' {
  interface FastifyContextConfig {
    requiresAccessToken?: boolean
  }

  interface RouteShorthandOptions {
    requiresAccessToken?: boolean
  }
}
