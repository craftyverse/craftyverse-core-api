import fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'

import accessTokenRouteLogging from './auth.hook'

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

    expect(info).toHaveBeenCalledWith('Protected route: requires access token (GET /protected)')
    expect(info).toHaveBeenCalledWith('Public route: does not require access token (GET /public)')
    expect(warn).toHaveBeenCalledWith('Unclassified route: requiresAccessToken is not set (GET /unclassified)')

    await app.close()
  })
})
