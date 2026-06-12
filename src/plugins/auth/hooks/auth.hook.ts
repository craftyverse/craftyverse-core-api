import type { FastifyInstance, FastifyRequest, RouteOptions } from 'fastify'
import createError from 'http-errors'
import { createHash, timingSafeEqual } from 'node:crypto'

type AccessTokenRouteOptions = RouteOptions & {
  requiresAccessToken?: boolean
}

type AccessTokenRouteAuthOptions = {
  serviceToken: string
}

const getRequiresAccessToken = (routeOptions: AccessTokenRouteOptions) => {
  return routeOptions.requiresAccessToken ?? routeOptions.config?.requiresAccessToken
}

const hashToken = (value: string) => createHash('sha256').update(value).digest()

const isValidServiceToken = (candidate: string, serviceToken: string) => {
  return timingSafeEqual(hashToken(candidate), hashToken(serviceToken))
}

const getBearerToken = (authorizationHeader: string | undefined) => {
  const [scheme, token, extra] = authorizationHeader?.trim().split(/\s+/) ?? []

  if (scheme?.toLowerCase() !== 'bearer' || !token || extra) {
    return undefined
  }

  return token
}

/**
 * Logs whether each route has explicitly declared access-token protection and
 * validates the shared service token for protected routes.
 */
async function accessTokenRouteLogging(app: FastifyInstance, options: AccessTokenRouteAuthOptions) {
  app.addHook('onRoute', (routeOptions: RouteOptions) => {
    if (routeOptions.method === 'HEAD') {
      return
    }

    const requiresAccessToken = getRequiresAccessToken(routeOptions as AccessTokenRouteOptions)
    const route = `${routeOptions.method} ${routeOptions.url}`

    if (requiresAccessToken !== undefined) {
      routeOptions.config = {
        ...routeOptions.config,
        requiresAccessToken,
      }
    }

    if (requiresAccessToken === true) {
      app.log.info(`Protected route: requires access token (${route})`)
      return
    }

    if (requiresAccessToken === false) {
      app.log.info(`Public route: does not require access token (${route})`)
      return
    }

    app.log.warn(`Unclassified route: requiresAccessToken is not set (${route})`)
  })

  app.addHook('preHandler', async (request: FastifyRequest) => {
    if (request.routeOptions.config?.requiresAccessToken !== true) {
      return
    }

    const token = getBearerToken(request.headers.authorization)

    if (!token || !isValidServiceToken(token, options.serviceToken)) {
      request.log.warn({
        message: 'Rejected request with missing or invalid service token',
        method: request.method,
        url: request.url,
      })

      throw createError.Unauthorized('Missing or invalid service token')
    }
  })
}

Object.defineProperty(accessTokenRouteLogging, Symbol.for('skip-override'), {
  value: true,
})

export const autoload = false

export default accessTokenRouteLogging
