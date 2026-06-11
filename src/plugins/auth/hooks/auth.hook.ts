import type { FastifyInstance, RouteOptions } from 'fastify'

type AccessTokenRouteOptions = RouteOptions & {
  requiresAccessToken?: boolean
}

/**
 * Logs whether each route has explicitly declared access-token protection.
 */
async function accessTokenRouteLogging(app: FastifyInstance) {
  app.addHook('onRoute', (routeOptions: RouteOptions) => {
    if (routeOptions.method === 'HEAD') {
      return
    }

    const { requiresAccessToken } = routeOptions as AccessTokenRouteOptions
    const route = `${routeOptions.method} ${routeOptions.url}`

    if (requiresAccessToken === true || routeOptions.config?.requiresAccessToken === true) {
      app.log.info(`Protected route: requires access token (${route})`)
      return
    }

    if (requiresAccessToken === false || routeOptions.config?.requiresAccessToken === false) {
      app.log.info(`Public route: does not require access token (${route})`)
      return
    }

    app.log.warn(`Unclassified route: requiresAccessToken is not set (${route})`)
  })
}

Object.defineProperty(accessTokenRouteLogging, Symbol.for('skip-override'), {
  value: true,
})

export const autoload = false

export default accessTokenRouteLogging
