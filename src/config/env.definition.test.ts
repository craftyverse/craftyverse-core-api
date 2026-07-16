import { afterEach, describe, expect, it, vi } from 'vitest'

import { defineConfig } from './env.definition'

const stubRequiredEnv = (overrides: Partial<NodeJS.ProcessEnv> = {}) => {
  const env = {
    AUTH0_AUDIENCE: 'https://api.craftyverse.test',
    AUTH0_CLIENT_ID: 'test-client-id',
    AUTH0_CLIENT_SECRET: 'test-client-secret',
    AUTH0_DOMAIN: 'test.auth0.local',
    CORE_API_SERVICE_TOKEN: 'test-service-token',
    DATABASE_URL: 'postgresql://localhost:5432/craftyverse_test',
    SMTP_FROM: 'Craftyverse <noreply@example.com>',
    SMTP_HOST: 'smtp.example.com',
    SMTP_NAME: 'Craftyverse',
    SMTP_PASS: 'test-smtp-password',
    SMTP_USERNAME: 'test-smtp-user',
    ...overrides,
  }

  for (const [key, value] of Object.entries(env)) {
    vi.stubEnv(key, value)
  }
}

describe('defineConfig', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('does not use implicit TLS in local environments', () => {
    stubRequiredEnv()

    expect(defineConfig('local').services.email.secure).toBe(false)
  })

  it('does not use implicit TLS in test environments', () => {
    stubRequiredEnv()

    expect(defineConfig('test').services.email.secure).toBe(false)
  })

  it('uses implicit TLS outside local and test environments', () => {
    stubRequiredEnv()

    expect(defineConfig('staging').services.email.secure).toBe(true)
    expect(defineConfig('production').services.email.secure).toBe(true)
  })

  it('uses the hardcoded SMTP port', () => {
    stubRequiredEnv()

    expect(defineConfig('local').services.email.port).toBe(2525)
  })
})
