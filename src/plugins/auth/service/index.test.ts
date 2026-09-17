import Fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'

const { createAuthService } = vi.hoisted(() => ({ createAuthService: vi.fn() }))
vi.mock('./auth.service', () => ({ createAuthService }))
vi.mock('@/plugins/email/service', () => ({ buildEmailService: vi.fn() }))

import { buildAuthService } from './index'

describe('buildAuthService', () => {
  it('shares the Auth0 authentication client while preserving each request logger', () => {
    const logger = Fastify({ logger: false }).log
    const nextLogger = logger.child({ requestId: 'next' })

    buildAuthService(logger)
    buildAuthService(nextLogger)

    const first = createAuthService.mock.calls[0]!
    const second = createAuthService.mock.calls[1]!
    expect(first[1]).toBe(second[1])
    expect(first[2]).toBe(logger)
    expect(second[2]).toBe(nextLogger)
  })
})
