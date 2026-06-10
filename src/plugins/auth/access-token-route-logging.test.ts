import fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'

import accessTokenRouteLogging from './access-token-route-logging'

describe('accessTokenRouteLogging', () => {
  it('logs protected, public, and unclassified route registrations', async () => {
    const app = fastify({ logger: false })
    const info = vi.spyOn(app.log, 'info').mockImplementation(() => undefined)
    const warn = vi.spyOn(app.log, 'warn').mockImplementation(() => undefined)

    app.register(accessTokenRouteLogging)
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

    expect(info).toHaveBeenCalledWith(
      { method: 'GET', path: '/protected' },
      'Protected route: requires access token',
    )
    expect(info).toHaveBeenCalledWith(
      { method: 'GET', path: '/public' },
      'Public route: does not require access token',
    )
    expect(warn).toHaveBeenCalledWith(
      { method: 'GET', path: '/unclassified' },
      'Unclassified route: requiresAccessToken is not set',
    )

    await app.close()
  })
})
