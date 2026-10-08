import {
  courseRepository,
  courseSubjectRepository,
  facultyRepository,
  institutionRepository,
  locationRepository,
  resourceRepository,
  subjectRepository,
  userRepository,
} from '@/models/repositories'
import accessTokenRouteLogging from '@/plugins/auth/hooks/auth.hook'
import facultyPlugin from '@/plugins/faculty/faculty.routes'
import * as facultyListQuery from '@/plugins/faculty/queries/list-faculty-query/list-faculty.query'
import { decorateServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import Fastify, { type FastifyInstance, type FastifyReply } from 'fastify'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { listFacultyController, ListFacultyRouteOptions, ListFacultySchema } from './list-faculty.controller'

const headers = { authorization: 'Bearer test-service-token' }

describe('listFacultyController', () => {
  let app: FastifyInstance
  let body: CoreTypes.faculty.CreateFacultyRequest

  beforeEach(async () => {
    app = Fastify({ logger: false })
    onTestFinished(() => app.close())
    decorateServices(app)
    await app.register(accessTokenRouteLogging, { serviceToken: 'test-service-token' })
    await app.register(facultyPlugin)
    await app.ready()
    const location = await locationRepository.save(
      locationRepository.create({
        city: 'Sydney',
        state: 'NSW',
        country: 'Australia',
        timezone: 'Australia/Sydney',
      }),
    )
    const institution = await institutionRepository.save(
      institutionRepository.create({
        name: 'Crafty University',
        type: 'university',
        status: 'active',
        locationId: location.id,
      }),
    )
    const user = await userRepository.save(
      userRepository.create({
        email: 'faculty-admin@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        role: 'platform-admin',
        status: 'verified',
      }),
    )
    body = {
      institutionId: institution.id,
      createdById: user.id,
      name: 'Engineering',
      code: 'ENG',
      type: 'faculty',
      status: 'active',
      description: 'Engineering faculty',
    }
  })

  const seed = (names: string[]) =>
    facultyRepository.save(names.map((name) => facultyRepository.create({ ...body, name })))
  const list = (query = '', institutionId = body.institutionId) =>
    app.inject({
      method: 'GET',
      url: `/faculty/institution/${institutionId}${query}`,
      headers,
    })

  it('declares the listing schemas and requires an access token', () => {
    expect(ListFacultyRouteOptions.config.requiresAccessToken).toBe(true)
    expect(ListFacultyRouteOptions.schema).toBe(ListFacultySchema)
    expect(ListFacultySchema.params).toBe(CoreTypes.faculty.ListFacultyParamSchema)
    expect(ListFacultySchema.querystring).toBe(CoreTypes.faculty.ListFacultyQueryStringSchema)
    expect(ListFacultySchema.response).toEqual({ 200: CoreTypes.faculty.ListFacultyReplySchema })
  })

  it('returns shared-schema faculty DTOs with relations, counts, and serialized timestamps', async () => {
    const [saved] = await seed(['Engineering'])
    const response = await list()

    expect(response.statusCode).toBe(200)
    const result = response.json<CoreTypes.faculty.ListFacultyReply>()
    expect([...Value.Errors(CoreTypes.faculty.ListFacultyReplySchema, result)]).toEqual([])
    expect(result.data).toHaveLength(1)
    expect(result.data[0]).toMatchObject({
      id: saved!.id,
      name: body.name,
      code: body.code,
      type: body.type,
      status: body.status,
      description: body.description,
      institution: { id: body.institutionId, location: { city: 'Sydney' } },
      createdBy: { id: body.createdById, email: 'faculty-admin@example.com' },
      subjectCount: 0,
      resourceCount: 0,
      createdAt: saved!.createdAt.toISOString(),
      updatedAt: saved!.updatedAt.toISOString(),
      deletedAt: null,
    })
    expect(result.data[0]).not.toHaveProperty('institutionId')
    expect(result.data[0]).not.toHaveProperty('createdById')
    expect(result.pagination).toEqual({ page: 1, pageSize: 20, total: 1, totalPages: 1 })
  })

  it('defaults to twenty sorted results and counts all matches', async () => {
    const names = Array.from({ length: 21 }, (_, index) => `Faculty ${String(index).padStart(2, '0')}`)
    await seed([...names].reverse())
    const response = await list()

    expect(response.statusCode).toBe(200)
    expect(response.json().data.map(({ name }: { name: string }) => name)).toEqual(names.slice(0, 20))
    expect(response.json().pagination).toEqual({ page: 1, pageSize: 20, total: 21, totalPages: 2 })
  })

  it('serializes distinct counts from shared subjects through the real service', async () => {
    const [parent] = await seed(['Engineering'])
    const courses = await courseRepository.save(
      ['Computing', 'Mechanics'].map((name) =>
        courseRepository.create({ ...body, name, type: 'course', facultyId: parent!.id }),
      ),
    )
    const subject = await subjectRepository.save(
      subjectRepository.create({
        institutionId: body.institutionId,
        createdById: body.createdById,
        name: 'Statistics',
        type: 'subject',
        code: 'STAT',
        status: 'active',
      }),
    )
    await courseSubjectRepository.insert(
      courses.map((course) => ({
        courseId: course.id,
        subjectId: subject.id,
        institutionId: body.institutionId,
      })),
    )
    await resourceRepository.save(
      resourceRepository.create({
        subjectId: subject.id,
        ownerUserId: body.createdById,
        title: 'Lecture notes',
        resourceType: 'document',
        status: 'active',
        processingStatus: 'pending',
      }),
    )

    const response = await list()

    expect(response.statusCode).toBe(200)
    expect(response.json().data).toEqual([
      expect.objectContaining({
        id: parent!.id,
        subjectCount: 1,
        resourceCount: 1,
      }),
    ])
    expect([...Value.Errors(CoreTypes.faculty.ListFacultyReplySchema, response.json())]).toEqual([])
  })

  it.each([
    ['?page=2&pageSize=2', ['Charlie', 'Delta'], 2, 2, 3],
    ['?page=3&pageSize=2', ['Echo'], 3, 2, 3],
    ['?page=4&pageSize=2', [], 4, 2, 3],
    ['?pageSize=2', ['Alpha', 'Bravo'], 1, 2, 3],
    ['?page=2', [], 2, 20, 1],
  ])('paginates persisted results for %s', async (query, names, page, pageSize, totalPages) => {
    await seed(['Echo', 'Charlie', 'Alpha', 'Delta', 'Bravo'])
    const response = await list(query)

    expect(response.statusCode).toBe(200)
    expect(response.json().data.map(({ name }: { name: string }) => name)).toEqual(names)
    expect(response.json().pagination).toEqual({ page, pageSize, total: 5, totalPages })
  })

  it.each([false, true])('returns an empty listing (unknown institution: %s)', async (unknown) => {
    if (unknown) await seed(['Engineering'])
    const response = await list('', unknown ? '00000000-0000-4000-8000-000000000000' : body.institutionId)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } })
  })

  it('excludes other institutions and soft-deleted faculties from results and totals', async () => {
    const [deleted] = await seed(['Arts', 'Engineering'])
    await facultyRepository.softDelete(deleted!.id)
    const original = await institutionRepository.findOneByOrFail({ id: body.institutionId })
    const other = await institutionRepository.save(
      institutionRepository.create({
        name: 'Other University',
        type: 'university',
        status: 'active',
        locationId: original.locationId,
      }),
    )
    await facultyRepository.save(facultyRepository.create({ ...body, institutionId: other.id, name: 'Medicine' }))
    const response = await list()

    expect(response.statusCode).toBe(200)
    expect(response.json().data.map(({ name }: { name: string }) => name)).toEqual(['Engineering'])
    expect(response.json().pagination.total).toBe(1)
    await expect(facultyRepository.count({ withDeleted: true })).resolves.toBe(3)
    const otherResponse = await list('', other.id)
    expect(otherResponse.statusCode).toBe(200)
    expect(otherResponse.json().data.map(({ name }: { name: string }) => name)).toEqual(['Medicine'])
    expect(otherResponse.json().pagination.total).toBe(1)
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
  ])('rejects invalid pagination: %s', async (query) => {
    const find = vi.spyOn(facultyListQuery, 'queryFacultyListWithCounts')
    const response = await list(query)

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ error: 'Bad Request', statusCode: 400 })
    expect(find).not.toHaveBeenCalled()
  })

  it.each(['', 'Bearer invalid-token'])('rejects missing or invalid authorization: %s', async (authorization) => {
    const find = vi.spyOn(facultyListQuery, 'queryFacultyListWithCounts')
    const response = await app.inject({
      method: 'GET',
      url: `/faculty/institution/${body.institutionId}`,
      headers: { authorization },
    })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toMatchObject({ message: 'Missing or invalid service token' })
    expect(find).not.toHaveBeenCalled()
  })

  it('returns a mapped PostgreSQL error for an invalid institution UUID', async () => {
    const response = await list('', 'invalid-uuid')

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      code: 'INVALID_VALUE_FORMAT',
      message: 'A supplied value has an invalid format',
    })
  })

  it('returns a service error when a persisted faculty cannot be serialized', async () => {
    await facultyRepository.save(facultyRepository.create({ ...body, status: 'invalid-status' }))
    const response = await list()

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({ message: 'Faculty has an invalid status' })
  })

  // Fastify always supplies query and params. Exercise these defensive guards
  // directly with the application's real service factories and database.
  it.each([
    { field: 'query', value: undefined },
    { field: 'query', value: null },
    { field: 'params', value: undefined },
    { field: 'params', value: null },
  ])('logs and rejects missing $field ($value)', async ({ field, value }) => {
    const error = vi.spyOn(app.log, 'error')
    const find = vi.spyOn(facultyListQuery, 'queryFacultyListWithCounts')
    const request = {
      server: app,
      log: app.log,
      query: {},
      params: { institutionId: body.institutionId },
      [field]: value,
    } as unknown as Parameters<typeof listFacultyController>[0]
    const message = 'There is insufficient data to retrieve requested resources'

    await expect(listFacultyController(request, {} as FastifyReply)).rejects.toMatchObject({ statusCode: 400, message })

    expect(error).toHaveBeenCalledExactlyOnceWith({ message })
    expect(find).not.toHaveBeenCalled()
  })
})
