import { afterEach, beforeEach, vi, type Mocked } from 'vitest'

import { createApp } from '@/app'
import type { AuthService } from '@/plugins/auth/service/auth.service'

declare global {
  // eslint-disable-next-line no-var
  var app: Awaited<ReturnType<typeof createApp>>
  // eslint-disable-next-line no-var
  var authService: Mocked<AuthService>
}

/**
 * Creates a lazily-populated mock service for tests.
 *
 * Any property read from the returned proxy becomes a stable `vi.fn()`, so test
 * setup does not need to list every service method up front. By default, each
 * generated mock throws with a clear message; individual tests should configure
 * only the methods they expect to call, for example:
 *
 * `globalThis.authService.userExists.mockResolvedValue(true)`
 *
 * The `then` property is intentionally ignored so the proxy is not treated as a
 * promise by async code or test helpers.
 */
const createMockService = <T extends object>(name: string) => {
  const mocks = new Map<PropertyKey, ReturnType<typeof vi.fn>>()

  return new Proxy(
    {},
    {
      get: (_target, property) => {
        if (property === 'then') {
          return undefined
        }

        if (!mocks.has(property)) {
          mocks.set(
            property,
            vi.fn(async () => {
              throw new Error(`${name}.${String(property)} was called without a test implementation`)
            }),
          )
        }

        return mocks.get(property)
      },
    },
  ) as Mocked<T>
}

beforeEach(async () => {
  globalThis.authService = createMockService<AuthService>('authService')
  globalThis.app = await createApp({
    logger: false,
    services: {
      auth: () => globalThis.authService,
    },
  })
})

afterEach(async () => {
  await globalThis.app?.close()
  vi.restoreAllMocks()
})
