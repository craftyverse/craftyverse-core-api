import fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'

import accessTokenRouteLogging from './auth.hook'

describe('accessTokenRouteLogging', () => {
  it('logs protected, public, and unclassified route registrations', async () => {
    const app = fastify({ logger: false })
    const info = vi.spyOn(app.log, 'info').mockImplementation(() => undefined)
    const warn = vi.spyOn(app.log, 'warn').mockImplementation(() => undefined)

    app.register(accessTokenRouteLogging, {
      serviceToken: 'test-service-token',
    })
    await app.after()

    app.get(
      '/protected',
      {
        requiresAccessToken: true,
      },
      async () => ({ ok: true }),
    )

    app.get(
      '/public',
      {
        requiresAccessToken: false,
      },
      async () => ({ ok: true }),
    )

    app.get('/unclassified', async () => ({ ok: true }))

    expect(info).toHaveBeenCalledWith('Protected route: requires access token (GET /protected)')
    expect(info).toHaveBeenCalledWith('Public route: does not require access token (GET /public)')
    expect(warn).toHaveBeenCalledWith('Unclassified route: requiresAccessToken is not set (GET /unclassified)')

    await app.close()
  })

  it('rejects protected routes without a valid bearer service token', async () => {
    const app = fastify({ logger: false })

    app.register(accessTokenRouteLogging, {
      serviceToken: 'test-service-token',
    })
    await app.after()

    app.get(
      '/protected',
      {
        config: {
          requiresAccessToken: true,
        },
      },
      async () => ({ ok: true }),
    )

    const missingTokenResponse = await app.inject({
      method: 'GET',
      url: '/protected',
    })
    const invalidTokenResponse = await app.inject({
      headers: {
        authorization: 'Bearer invalid-token',
      },
      method: 'GET',
      url: '/protected',
    })

    expect(missingTokenResponse.statusCode).toBe(401)
    expect(invalidTokenResponse.statusCode).toBe(401)

    await app.close()
  })

  it('allows protected routes with the configured bearer service token', async () => {
    const app = fastify({ logger: false })

    app.register(accessTokenRouteLogging, {
      serviceToken: 'test-service-token',
    })
    await app.after()

    app.get(
      '/protected',
      {
        config: {
          requiresAccessToken: true,
        },
      },
      async () => ({ ok: true }),
    )

    const response = await app.inject({
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'GET',
      url: '/protected',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ ok: true })

    await app.close()
  })
})
