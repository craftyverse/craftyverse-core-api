import type { FastifyInstance, RouteOptions } from 'fastify'

type AccessTokenRouteOptions = RouteOptions & {
  requiresAccessToken?: boolean
}

/**
 * Logs whether each route has explicitly declared access-token protection.
 */
async function accessTokenRouteLogging(app: FastifyInstance) {
  app.addHook('onRoute', (routeOptions: RouteOptions) => {
    const { requiresAccessToken } = routeOptions as AccessTokenRouteOptions
    const logContext = {
      method: routeOptions.method,
      path: routeOptions.url,
    }

    if (requiresAccessToken === true || routeOptions.config?.requiresAccessToken === true) {
      app.log.info(logContext, 'Protected route: requires access token')
      return
    }

    if (requiresAccessToken === false || routeOptions.config?.requiresAccessToken === false) {
      app.log.info(logContext, 'Public route: does not require access token')
      return
    }

    app.log.warn(logContext, 'Unclassified route: requiresAccessToken is not set')
  })
}

Object.defineProperty(accessTokenRouteLogging, Symbol.for('skip-override'), {
  value: true,
})

export default accessTokenRouteLogging
