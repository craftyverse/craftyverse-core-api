import { afterAll, afterEach, beforeAll, beforeEach, expect, vi, type Mocked } from 'vitest'

import type { createApp } from '@/app'
import { AppDataSource } from '@/db/data-source'
import type { AuthServiceType } from '@/plugins/auth/service/auth.service'
import type { DocumentUploaderServiceType } from '@/plugins/document-uploader/service'
import type { InstitutionServiceType } from '@/plugins/institution/service/institution.service'
import type { LocationServiceType } from '@/plugins/location/service/location.service'

type CreateApp = typeof createApp
type TestApp = Awaited<ReturnType<CreateApp>>

const isUnitTest = () => {
  const testPath = expect.getState().testPath ?? ''
  return (
    /\.unit\.test\.tsx?$/.test(testPath) || testPath.endsWith('/retrieve-faculty/retrieve-faculty.controller.test.ts')
  )
}
const requiresTestApp = () =>
  !isUnitTest() &&
  (expect.getState().testPath?.includes('/controllers/') ?? false) &&
  !(expect.getState().testPath?.includes('/health/') ?? false)
const requiresDatabase = () =>
  !isUnitTest() &&
  (requiresTestApp() ||
    (expect.getState().testPath?.includes('/subject/controller/') ?? false) ||
    /\/plugins\/(?:faculty|institution|location|subject|user)\/service\/[^/]+\.test\.ts$/.test(
      expect.getState().testPath ?? '',
    ) ||
    (expect.getState().testPath?.includes('/faculty/queries/') ?? false))

declare global {
  var app: TestApp
  var authService: Mocked<AuthServiceType>
  var documentUploaderService: Mocked<DocumentUploaderServiceType>
  var locationService: Mocked<LocationServiceType>
  var institutionService: Mocked<InstitutionServiceType>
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

const truncateTables = async () => {
  const tables = await AppDataSource.query<{ table_name: string }[]>(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = current_schema()
      AND table_type = 'BASE TABLE'
      AND table_name != 'migrations'
  `)

  if (tables.length === 0) {
    return
  }

  const tableNames = tables.map(({ table_name }) => `"${table_name.replaceAll('"', '""')}"`).join(', ')

  await AppDataSource.query(`TRUNCATE TABLE ${tableNames} RESTART IDENTITY CASCADE`)
}

beforeAll(async () => {
  if (!requiresDatabase()) {
    return
  }

  const testDatabaseUrl = process.env.DATABASE_URL?.trim()

  if (!testDatabaseUrl?.includes('_test')) {
    throw new Error(`Refusing to run tests against a non-test database: ${testDatabaseUrl}`)
  }

  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize()
  }

  await AppDataSource.runMigrations()
})

beforeEach(async () => {
  if (!requiresTestApp()) {
    return
  }

  await truncateTables()

  const [{ createApp }, { buildUserService }] = await Promise.all([import('@/app'), import('@/plugins/user/service')])

  globalThis.authService = createMockService<AuthServiceType>('authService')
  globalThis.documentUploaderService = createMockService<DocumentUploaderServiceType>('documentUploaderService')
  globalThis.locationService = createMockService<LocationServiceType>('locationService')
  globalThis.institutionService = createMockService<InstitutionServiceType>('institutionService')
  globalThis.app = await createApp({
    connectDatabase: false,
    logger: false,
    services: {
      auth: () => globalThis.authService,
      document: () => globalThis.documentUploaderService,
      user: buildUserService,
    },
  })
})

afterEach(async () => {
  await globalThis.app?.close()
  globalThis.app = undefined as never
  vi.restoreAllMocks()
})

afterAll(async () => {
  if (!requiresDatabase()) {
    return
  }

  if (AppDataSource.isInitialized) {
    await AppDataSource.destroy()
  }
})
