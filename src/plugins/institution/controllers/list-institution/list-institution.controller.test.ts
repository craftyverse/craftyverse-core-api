import { facultyRepository, institutionRepository, locationRepository, userRepository } from '@/models/repositories'
import accessTokenRouteLogging from '@/plugins/auth/hooks/auth.hook'
import institutionPlugin from '@/plugins/institution/institution.routes'
import { decorateServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import Fastify, { type FastifyInstance, type FastifyReply } from 'fastify'
import { QueryFailedError } from 'typeorm'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import {
  listInstitutionController,
  ListInstitutionRouteOptions,
  ListInstitutionSchema,
} from './list-institution.controller'

const headers = { authorization: 'Bearer test-service-token' }

describe('listInstitutionController', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    app = Fastify({ logger: false })
    onTestFinished(() => app.close())
    decorateServices(app)
    await app.register(accessTokenRouteLogging, { serviceToken: 'test-service-token' })
    await app.register(institutionPlugin)
    await app.ready()
  })

  const seed = async (names: string[]) => {
    const location = await locationRepository.save(
      locationRepository.create({
        city: 'Sydney',
        state: 'NSW',
        country: 'Australia',
        timezone: 'Australia/Sydney',
        addressLine1: '1 College Street',
        addressLine2: 'Building A',
      }),
    )
    const institutions = await institutionRepository.save(
      names.map((name) =>
        institutionRepository.create({
          name,
          type: 'university',
          status: 'active',
          locationId: location.id,
        }),
      ),
    )
    return { institutions, location }
  }
  const list = (query = '') => app.inject({ method: 'GET', url: `/institution${query}`, headers })

  const seedFaculties = async (institutionIds: string[]) => {
    const user = await userRepository.save(
      userRepository.create({
        email: 'faculty-count@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        role: 'platform-admin',
        status: 'verified',
      }),
    )
    return facultyRepository.save(
      institutionIds.map((institutionId, index) =>
        facultyRepository.create({
          institutionId,
          createdById: user.id,
          name: `Faculty ${index}`,
          code: `F${index}`,
          type: 'faculty',
          status: 'active',
        }),
      ),
    )
  }

  it('declares the request and response schemas and requires an access token', () => {
    expect(ListInstitutionRouteOptions.config).toEqual({ requiresAccessToken: true })
    expect(ListInstitutionRouteOptions.schema).toBe(ListInstitutionSchema)
    expect(ListInstitutionSchema.querystring).toBe(CoreTypes.institution.ListInstitutionQueryStringSchema)
    expect(ListInstitutionSchema.response).toEqual({ 200: CoreTypes.institution.ListInstitutionResponseSchema })
    expect(ListInstitutionSchema.description).toBe('List institutions')
    expect(ListInstitutionSchema.tags).toEqual(['institution'])
  })

  it.each([true, false])('returns persisted institutions (optional fields present: %s)', async (optional) => {
    const {
      institutions: [saved],
      location,
    } = await seed(['Crafty University'])
    const fields = {
      website: 'https://crafty.edu.au',
      domain: 'crafty.edu.au',
      logoAssetId: 'documents/user/logos/logo.png',
      brandImageAssetId: 'brand',
      primaryBrandColor: '#123456',
      secondaryBrandColor: '#ABCDEF',
    }
    if (optional) await institutionRepository.update(saved!.id, fields)
    const persisted = await institutionRepository.findOneByOrFail({ id: saved!.id })

    const response = await list()

    expect(response.statusCode).toBe(200)
    const result = response.json<CoreTypes.institution.ListInstitutionResponse>()
    expect([...Value.Errors(CoreTypes.institution.ListInstitutionResponseSchema, result)]).toEqual([])
    const { logoAssetId, ...fieldsWithoutLogo } = fields
    expect(result.data).toEqual([
      {
        id: saved!.id,
        name: 'Crafty University',
        type: 'university',
        status: 'active',
        facultyCount: 0,
        ...(optional ? { ...fieldsWithoutLogo, logoAssetId: expect.stringContaining('X-Amz-Signature') } : {}),
        location: {
          id: location.id,
          city: 'Sydney',
          state: 'NSW',
          country: 'Australia',
          timezone: 'Australia/Sydney',
          addressLine1: '1 College Street',
          addressLine2: 'Building A',
          createdAt: location.createdAt.toISOString(),
          updatedAt: location.updatedAt.toISOString(),
          deletedAt: null,
        },
        createdAt: persisted.createdAt.toISOString(),
        updatedAt: persisted.updatedAt.toISOString(),
        deletedAt: null,
      },
    ])
    expect(result.pagination).toEqual({ page: 1, pageSize: 20, total: 1, totalPages: 1 })
    if (optional) {
      expect(decodeURIComponent(result.data[0]?.logoAssetId ?? '')).toContain('documents/user/logos/logo.png')
      expect(result.data[0]?.logoAssetId).not.toBe(logoAssetId)
    }
  })

  it('preserves computed faculty counts in the serialized HTTP response', async () => {
    const {
      institutions: [alpha, bravo],
    } = await seed(['Alpha', 'Bravo'])
    await seedFaculties([alpha!.id, alpha!.id])

    const response = await list()

    expect(response.statusCode).toBe(200)
    expect(response.json().data).toMatchObject([
      { id: alpha!.id, facultyCount: 2 },
      { id: bravo!.id, facultyCount: 0 },
    ])
  })

  it('excludes soft-deleted faculties from counts in the HTTP response', async () => {
    const {
      institutions: [alpha, bravo],
    } = await seed(['Alpha', 'Bravo'])
    const [, deleted, onlyDeleted] = await seedFaculties([alpha!.id, alpha!.id, bravo!.id])
    await facultyRepository.softDelete([deleted!.id, onlyDeleted!.id])

    const response = await list()

    expect(response.statusCode).toBe(200)
    const result = response.json<CoreTypes.institution.ListInstitutionResponse>()
    expect(result.data).toMatchObject([
      { id: alpha!.id, facultyCount: 1 },
      { id: bravo!.id, facultyCount: 0 },
    ])
    expect([...Value.Errors(CoreTypes.institution.ListInstitutionResponseSchema, result)]).toEqual([])
  })

  it('keeps faculty counts associated with the correct institutions across pages', async () => {
    const {
      institutions: [alpha, bravo, charlie],
    } = await seed(['Alpha', 'Bravo', 'Charlie'])
    await seedFaculties([alpha!.id, alpha!.id, bravo!.id, bravo!.id, bravo!.id])

    for (const [page, institution, count] of [
      [1, alpha!, 2],
      [2, bravo!, 3],
      [3, charlie!, 0],
    ] as const) {
      const response = await list(`?page=${page}&pageSize=1`)

      expect(response.statusCode).toBe(200)
      const result = response.json<CoreTypes.institution.ListInstitutionResponse>()
      expect(result.data).toHaveLength(1)
      expect(result.data[0]).toMatchObject({ id: institution.id, facultyCount: count })
      expect(result.data[0]).not.toHaveProperty('faculties')
      expect(result.pagination).toEqual({ page, pageSize: 1, total: 3, totalPages: 3 })
      expect([...Value.Errors(CoreTypes.institution.ListInstitutionResponseSchema, result)]).toEqual([])
    }
  })

  it('defaults to twenty sorted results and counts all matching institutions', async () => {
    const names = Array.from({ length: 21 }, (_, index) => `University ${String(index).padStart(2, '0')}`)
    await seed([...names].reverse())

    const response = await list()

    expect(response.statusCode).toBe(200)
    expect(response.json().data.map(({ name }: { name: string }) => name)).toEqual(names.slice(0, 20))
    expect(response.json().pagination).toEqual({ page: 1, pageSize: 20, total: 21, totalPages: 2 })
  })

  it.each([
    ['?page=2&pageSize=2', ['Charlie', 'Delta'], 2, 2, 3],
    ['?page=3&pageSize=2', ['Echo'], 3, 2, 3],
    ['?page=4&pageSize=2', [], 4, 2, 3],
    ['?pageSize=2', ['Alpha', 'Bravo'], 1, 2, 3],
    ['?page=2', [], 2, 20, 1],
    ['?pageSize=100', ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'], 1, 100, 1],
  ])('paginates persisted results for %s', async (query, names, page, pageSize, totalPages) => {
    await seed(['Echo', 'Charlie', 'Alpha', 'Delta', 'Bravo'])

    const response = await list(query)

    expect(response.statusCode).toBe(200)
    expect(response.json().data.map(({ name }: { name: string }) => name)).toEqual(names)
    expect(response.json().pagination).toEqual({ page, pageSize, total: 5, totalPages })
  })

  it('returns an empty list and zero pages when no institutions exist', async () => {
    const response = await list()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } })
  })

  it('excludes soft-deleted institutions from results and totals', async () => {
    const {
      institutions: [deleted, active],
    } = await seed(['Arts University', 'Engineering University'])
    await institutionRepository.softDelete(deleted!.id)

    const response = await list()

    expect(response.statusCode).toBe(200)
    expect(response.json().data.map(({ id }: { id: string }) => id)).toEqual([active!.id])
    expect(response.json().pagination).toEqual({ page: 1, pageSize: 20, total: 1, totalPages: 1 })
    await expect(institutionRepository.count({ withDeleted: true })).resolves.toBe(2)
  })

  it.each([
    '?page=0',
    '?page=-1',
    '?page=1.5',
    '?page=abc',
    '?pageSize=0',
    '?pageSize=101',
    '?pageSize=1.5',
    '?pageSize=abc',
  ])('rejects invalid pagination before querying: %s', async (query) => {
    const find = vi.spyOn(institutionRepository, 'createQueryBuilder')

    const response = await list(query)

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ error: 'Bad Request', statusCode: 400 })
    expect(find).not.toHaveBeenCalled()
  })

  it.each(['', 'Bearer invalid-token'])('rejects missing or invalid authorization: %s', async (authorization) => {
    const find = vi.spyOn(institutionRepository, 'createQueryBuilder')

    const response = await app.inject({ method: 'GET', url: '/institution', headers: { authorization } })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toMatchObject({ message: 'Missing or invalid service token' })
    expect(find).not.toHaveBeenCalled()
  })

  it.each([
    { failure: new Error('Institution query failed'), status: 500, message: 'Institution query failed' },
    {
      failure: new QueryFailedError(
        'SELECT * FROM institution',
        [],
        Object.assign(new Error('Transaction failed'), { code: '40001' }),
      ),
      status: 503,
      message: 'The operation could not be completed; please retry',
    },
  ])('returns $status when the repository fails', async ({ failure, status, message }) => {
    // Inject failures without disrupting the shared test database; the service remains real.
    const queryBuilder = institutionRepository.createQueryBuilder('institution')
    vi.spyOn(queryBuilder, 'getRawAndEntities').mockRejectedValueOnce(failure)
    const find = vi.spyOn(institutionRepository, 'createQueryBuilder').mockReturnValueOnce(queryBuilder)

    const response = await list()

    expect(response.statusCode).toBe(status)
    expect(response.json()).toMatchObject({ statusCode: status, message })
    expect(find).toHaveBeenCalledOnce()
  })

  // Fastify always supplies a query object. Exercise this defensive guard directly
  // with the application's real service factories and database connection.
  it.each([undefined, null])('logs and rejects a %s query', async (query) => {
    const error = vi.spyOn(app.log, 'error')
    const find = vi.spyOn(institutionRepository, 'createQueryBuilder')
    const send = vi.fn()
    const status = vi.fn()
    const request = { server: app, log: app.log, query } as unknown as Parameters<typeof listInstitutionController>[0]
    const message = 'Missing query parameters'

    await expect(listInstitutionController(request, { status, send } as unknown as FastifyReply)).rejects.toMatchObject(
      { statusCode: 400, message },
    )

    expect(error).toHaveBeenCalledExactlyOnceWith({ message })
    expect(find).not.toHaveBeenCalled()
    expect(status).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })
})
