import { AppDataSource } from '@/db/data-source'
import { facultyRepository, institutionRepository, locationRepository, userRepository } from '@/models/repositories'
import * as facultyListQuery from '@/plugins/faculty/queries/list-faculty-query/list-faculty.query'
import { CommonTypes, CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import Fastify, { type FastifyInstance } from 'fastify'
import { EntityNotFoundError, QueryFailedError } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFacultyService } from './faculty.service'

// A schema-free route exercises the service's own guards through inject.
// Database initialization, migrations, and the test-database guard live in test/setup.ts.
describe('createFacultyService through inject', () => {
  let app: FastifyInstance
  let body: CoreTypes.faculty.CreateFacultyRequest

  const truncateFixtures = async () => {
    await AppDataSource.query('TRUNCATE TABLE "faculty", "institution", "location", "users" RESTART IDENTITY CASCADE')
  }

  beforeEach(async () => {
    await truncateFixtures()
    const location = await locationRepository.save(
      locationRepository.create({
        addressLine1: '1 Learning Lane',
        addressLine2: 'Campus',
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
      type: 'faculty',
      name: 'Engineering',
      code: 'ENG',
      status: 'active',
      description: 'Engineering faculty',
    }
    app = Fastify({ logger: false })
    const service = createFacultyService(app.log)
    app.post<{ Body: CoreTypes.faculty.CreateFacultyRequest }>('/faculty', (request) =>
      service.createFaculty(request.body),
    )
    await app.ready()
  })

  afterEach(async () => {
    await app?.close()
    await truncateFixtures()
  })

  const create = (payload: object = body) => app.inject({ method: 'POST', url: '/faculty', payload })

  it('persists the faculty and returns its creator, institution, location, and ISO timestamps', async () => {
    const warn = vi.spyOn(app.log, 'warn')
    const response = await create()
    expect(response.statusCode).toBe(200)
    const result = response.json<CoreTypes.faculty.CreateFacultyReply>()
    expect([...Value.Errors(CoreTypes.faculty.CreateFacultyReplySchema, result)]).toEqual([])
    expect(result).toMatchObject({
      name: body.name,
      code: body.code,
      type: body.type,
      status: body.status,
      description: body.description,
      institution: {
        id: body.institutionId,
        name: 'Crafty University',
        location: { city: 'Sydney', timezone: 'Australia/Sydney' },
      },
      createdBy: { id: body.createdById, email: 'faculty-admin@example.com', role: 'platform-admin' },
      deletedAt: null,
    })
    const persisted = await facultyRepository.findOneByOrFail({ id: result.id })
    expect(persisted).toMatchObject(body)
    expect(result.createdAt).toBe(persisted.createdAt.toISOString())
    expect(result.updatedAt).toBe(persisted.updatedAt.toISOString())
    await expect(facultyRepository.count()).resolves.toBe(1)
    expect(warn).not.toHaveBeenCalled()
  })

  it('omits an absent description from the response', async () => {
    delete body.description
    const response = await create()
    expect(response.statusCode).toBe(200)
    expect(response.json()).not.toHaveProperty('description')
    expect([...Value.Errors(CoreTypes.faculty.CreateFacultyReplySchema, response.json())]).toEqual([])
  })

  it('preserves an empty description', async () => {
    const response = await create({ ...body, description: '' })
    expect(response.statusCode).toBe(200)
    expect(response.json().description).toBe('')
  })

  it('rejects a missing request before writing and logs the error', async () => {
    const error = vi.spyOn(app.log, 'error')
    const response = await app.inject({ method: 'POST', url: '/faculty' })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ message: 'Recieved incorrect request', statusCode: 400 })
    expect(error).toHaveBeenCalledWith({ message: 'Recieved incorrect request' })
    await expect(facultyRepository.count()).resolves.toBe(0)
  })

  it('maps a case-insensitive duplicate name within an institution to a conflict', async () => {
    expect((await create()).statusCode).toBe(200)
    const warn = vi.spyOn(app.log, 'warn')
    const response = await create({ ...body, name: 'ENGINEERING' })
    expect(response.statusCode).toBe(409)
    expect(response.json()).toMatchObject({
      code: 'FACULTY_NAME_CONFLICT',
      message: 'A faculty with this name already exists at this institution',
    })
    expect(warn).toHaveBeenCalledWith({
      code: 'FACULTY_NAME_CONFLICT',
      message: 'A faculty with this name already exists at this institution',
    })
    await expect(facultyRepository.count()).resolves.toBe(1)
  })

  it('allows the same name at another institution', async () => {
    expect((await create()).statusCode).toBe(200)
    const original = await institutionRepository.findOneByOrFail({ id: body.institutionId })
    const other = await institutionRepository.save(
      institutionRepository.create({
        name: 'Other University',
        type: 'university',
        status: 'active',
        locationId: original.locationId,
      }),
    )
    const response = await create({ ...body, institutionId: other.id })
    expect(response.statusCode).toBe(200)
    expect(response.json().institution.id).toBe(other.id)
    await expect(facultyRepository.count()).resolves.toBe(2)
  })

  it('allows reusing the name of a soft-deleted faculty', async () => {
    const first = await create()
    expect(first.statusCode).toBe(200)
    await facultyRepository.softDelete(first.json().id)
    const response = await create()
    expect(response.statusCode).toBe(200)
    expect(response.json().id).not.toBe(first.json().id)
    await expect(facultyRepository.count()).resolves.toBe(1)
    await expect(facultyRepository.count({ withDeleted: true })).resolves.toBe(2)
  })

  it.each([
    [
      'institutionId',
      'FACULTY_INSTITUTION_CONFLICT',
      'The related institution does not exist or is still referenced by a faculty',
    ],
    [
      'createdById',
      'FACULTY_CREATOR_CONFLICT',
      'The related creator does not exist or is still referenced by a faculty',
    ],
  ])('maps a missing %s to a foreign-key conflict', async (field, code, message) => {
    const warn = vi.spyOn(app.log, 'warn')
    const response = await create({ ...body, [field]: '00000000-0000-0000-0000-000000000000' })
    expect(response.statusCode).toBe(409)
    expect(response.json()).toMatchObject({ code, message })
    expect(warn).toHaveBeenCalledWith({ code, message })
    await expect(facultyRepository.count()).resolves.toBe(0)
  })

  it('maps a database not-null violation to bad request', async () => {
    const response = await create({ ...body, name: null })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ code: 'REQUIRED_VALUE_MISSING', message: 'A required value is missing' })
    await expect(facultyRepository.count()).resolves.toBe(0)
  })

  it('maps an invalid UUID to bad request', async () => {
    const response = await create({ ...body, institutionId: 'invalid' })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ code: 'INVALID_VALUE_FORMAT' })
    await expect(facultyRepository.count()).resolves.toBe(0)
  })

  it('propagates an unmapped database error', async () => {
    const warn = vi.spyOn(app.log, 'warn')
    const response = await create({ ...body, code: 'TOO-LONG-FOR-THE-COLUMN' })
    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({ code: '22001', message: 'value too long for type character varying(10)' })
    expect(warn).not.toHaveBeenCalled()
    await expect(facultyRepository.count()).resolves.toBe(0)
  })

  it('propagates a reload failure without mapping it to a database conflict', async () => {
    const failure = new Error('Faculty reload failed')
    vi.spyOn(facultyRepository, 'findOneOrFail').mockRejectedValueOnce(failure)
    const warn = vi.spyOn(app.log, 'warn')
    const response = await create()
    expect(response.statusCode).toBe(500)
    expect(response.json().message).toBe(failure.message)
    expect(warn).not.toHaveBeenCalled()
    // Saving precedes reloading; a reload failure does not roll back the insert.
    await expect(facultyRepository.count()).resolves.toBe(1)
  })

  describe('retrieveFaculty', () => {
    const retrieve = (id: string) => createFacultyService(app.log).retrieveFaculty(id)
    const seedFaculty = (fields: object = {}) =>
      facultyRepository.save(facultyRepository.create({ ...body, ...fields }))

    it('retrieves the requested faculty with relations and serialized timestamps', async () => {
      await seedFaculty({ name: 'Arts', code: 'ART' })
      const saved = await seedFaculty({ iconKey: 'building', colorKey: '#883AE1' })
      const error = vi.spyOn(app.log, 'error')
      const warn = vi.spyOn(app.log, 'warn')

      const result = await retrieve(saved.id)

      expect([...Value.Errors(CommonTypes.FacultySchema, result)]).toEqual([])
      expect(result).toMatchObject({
        id: saved.id,
        name: body.name,
        code: body.code,
        type: body.type,
        status: body.status,
        description: body.description,
        iconKey: 'building',
        colorKey: '#883AE1',
        institution: {
          id: body.institutionId,
          name: 'Crafty University',
          location: { city: 'Sydney', timezone: 'Australia/Sydney' },
        },
        createdBy: { id: body.createdById, email: 'faculty-admin@example.com', role: 'platform-admin' },
        createdAt: saved.createdAt.toISOString(),
        updatedAt: saved.updatedAt.toISOString(),
        deletedAt: null,
      })
      expect(result).not.toHaveProperty('institutionId')
      expect(result).not.toHaveProperty('createdById')
      expect(error).not.toHaveBeenCalled()
      expect(warn).not.toHaveBeenCalled()
    })

    it.each(['draft', 'approved', 'rejected', 'cancelled', 'pending_review', 'active'])(
      'returns a faculty with status %s',
      async (status) => {
        const saved = await seedFaculty({ status })

        const result = await retrieve(saved.id)

        expect(result.status).toBe(status)
        expect(Value.Check(CommonTypes.FacultySchema, result)).toBe(true)
      },
    )

    it('omits nullable description, icon, and color from the response', async () => {
      delete body.description
      const saved = await seedFaculty()

      const result = await retrieve(saved.id)

      expect(result).not.toHaveProperty('description')
      expect(result).not.toHaveProperty('iconKey')
      expect(result).not.toHaveProperty('colorKey')
      expect(Value.Check(CommonTypes.FacultySchema, result)).toBe(true)
    })

    it('preserves an empty description', async () => {
      const saved = await seedFaculty({ description: '' })

      expect((await retrieve(saved.id)).description).toBe('')
    })

    it.each(['', undefined, null])('rejects missing ID %j and logs the error', async (id) => {
      const error = vi.spyOn(app.log, 'error')
      const warn = vi.spyOn(app.log, 'warn')
      const message = 'no valid faculty id provided'

      // Exercise callers that bypass the TypeScript signature.
      await expect(retrieve(id as string)).rejects.toMatchObject({ statusCode: 400, message })

      expect(error).toHaveBeenCalledExactlyOnceWith(message)
      expect(warn).not.toHaveBeenCalled()
    })

    it.each(['invalid-uuid', ' '])('maps invalid UUID %j to bad request', async (id) => {
      const warn = vi.spyOn(app.log, 'warn')
      const message = 'A supplied value has an invalid format'

      await expect(retrieve(id)).rejects.toMatchObject({
        statusCode: 400,
        code: 'INVALID_VALUE_FORMAT',
        message,
        cause: expect.any(QueryFailedError),
      })
      expect(warn).toHaveBeenCalledExactlyOnceWith({ code: 'INVALID_VALUE_FORMAT', message })
    })

    it('propagates the repository not-found error for an unknown ID', async () => {
      const warn = vi.spyOn(app.log, 'warn')

      await expect(retrieve('00000000-0000-4000-8000-000000000000')).rejects.toBeInstanceOf(EntityNotFoundError)

      expect(warn).not.toHaveBeenCalled()
    })

    it('excludes soft-deleted faculties', async () => {
      const saved = await seedFaculty()
      await facultyRepository.softDelete(saved.id)

      await expect(retrieve(saved.id)).rejects.toBeInstanceOf(EntityNotFoundError)
      await expect(facultyRepository.count({ withDeleted: true })).resolves.toBe(1)
    })

    it('propagates DTO validation failures without logging a mapped warning', async () => {
      const saved = await seedFaculty({ status: 'invalid-status' })
      const warn = vi.spyOn(app.log, 'warn')

      await expect(retrieve(saved.id)).rejects.toMatchObject({
        statusCode: 500,
        message: 'Faculty has an invalid status',
      })
      expect(warn).not.toHaveBeenCalled()
    })
  })

  describe('updateFaculty', () => {
    const update = (request: CoreTypes.faculty.UpdateFacultyRequest) =>
      createFacultyService(app.log).updateFaculty(request)

    it('updates the requested fields and returns the reloaded faculty DTO', async () => {
      const created = await create()
      const facultyId = created.json<CoreTypes.faculty.CreateFacultyReply>().id
      const fields = {
        name: 'Arts',
        iconKey: 'palette',
        colorKey: '#883AE1',
      }

      const result = await update({ facultyId, fields })

      expect([...Value.Errors(CoreTypes.faculty.UpdateFacultyReplySchema, result)]).toEqual([])
      expect(result).toMatchObject({
        id: facultyId,
        name: fields.name,
        code: body.code,
        iconKey: fields.iconKey,
        colorKey: fields.colorKey,
        institution: { id: body.institutionId },
        createdBy: { id: body.createdById },
      })
      await expect(facultyRepository.findOneByOrFail({ id: facultyId })).resolves.toMatchObject(fields)
    })

    it('returns not found when the faculty does not exist', async () => {
      await expect(
        update({
          facultyId: '00000000-0000-4000-8000-000000000000',
          fields: { name: 'Arts' },
        }),
      ).rejects.toMatchObject({ statusCode: 404, message: 'Faculty not found' })
    })

    it('maps a duplicate faculty name to a conflict', async () => {
      expect((await create()).statusCode).toBe(200)
      const target = await create({ ...body, name: 'Arts', code: 'ART' })
      const warn = vi.spyOn(app.log, 'warn')

      await expect(
        update({
          facultyId: target.json<CoreTypes.faculty.CreateFacultyReply>().id,
          fields: { name: body.name },
        }),
      ).rejects.toMatchObject({
        statusCode: 409,
        code: 'FACULTY_NAME_CONFLICT',
        message: 'A faculty with this name already exists at this institution',
      })
      expect(warn).toHaveBeenCalledExactlyOnceWith({
        code: 'FACULTY_NAME_CONFLICT',
        message: 'A faculty with this name already exists at this institution',
      })
      await expect(
        facultyRepository.findOneByOrFail({ id: target.json<CoreTypes.faculty.CreateFacultyReply>().id }),
      ).resolves.toMatchObject({ name: 'Arts' })
    })
  })

  describe('listFaculties', () => {
    type ListArgs = Parameters<ReturnType<typeof createFacultyService>['listFaculties']>[0]

    const list = (query: ListArgs['query'] = {}, institutionId = body.institutionId) =>
      createFacultyService(app.log).listFaculties({ query, param: { institutionId } })

    const seedFaculties = async (names: string[]) =>
      facultyRepository.save(names.map((name) => facultyRepository.create({ ...body, name })))

    it('returns shared-schema faculty DTOs with relations, counts, and serialized timestamps', async () => {
      const [saved] = await seedFaculties(['Engineering'])
      const result = await list()

      expect([...Value.Errors(CoreTypes.faculty.ListFacultyReplySchema, result)]).toEqual([])
      expect(result.data).toHaveLength(1)
      expect(result.data[0]).toMatchObject({
        id: saved!.id,
        name: body.name,
        type: body.type,
        code: body.code,
        description: body.description,
        status: body.status,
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
    })

    it.each([1, 2])('uses one database round trip for page %i, including empty pages', async (page) => {
      await seedFaculties(['Engineering'])
      const logQuery = vi.spyOn(AppDataSource.logger, 'logQuery')

      const result = await list({ page, pageSize: 1 })

      expect(logQuery).toHaveBeenCalledTimes(1)
      expect(result.data).toHaveLength(page === 1 ? 1 : 0)
      expect(result.pagination.total).toBe(1)
    })

    it('defaults to page one with twenty results and counts all matches', async () => {
      const names = Array.from({ length: 21 }, (_, index) => `Faculty ${String(index).padStart(2, '0')}`)
      await seedFaculties([...names].reverse())

      const result = await list()

      expect(result.data.map(({ name }) => name)).toEqual(names.slice(0, 20))
      expect(result.pagination).toEqual({ page: 1, pageSize: 20, total: 21, totalPages: 2 })
    })

    it.each<[ListArgs['query'], string[], number]>([
      [{ page: 2, pageSize: 2 }, ['Charlie', 'Delta'], 3],
      [{ page: 3, pageSize: 2 }, ['Echo'], 3],
      [{ page: 4, pageSize: 2 }, [], 3],
      [{ page: 1, pageSize: 5 }, ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'], 1],
      [{ pageSize: 2 }, ['Alpha', 'Bravo'], 3],
      [{ page: 2 }, [], 1],
    ])('paginates sorted results for %j', async (query, expectedNames, totalPages) => {
      await seedFaculties(['Echo', 'Charlie', 'Alpha', 'Delta', 'Bravo'])

      const result = await list(query)

      expect(result.data.map(({ name }) => name)).toEqual(expectedNames)
      expect(result.pagination).toEqual({
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        total: 5,
        totalPages,
      })
    })

    it('returns an empty list and zero pages when no faculties match', async () => {
      const result = await list()

      expect(result).toEqual({
        data: [],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      })
      expect([...Value.Errors(CoreTypes.faculty.ListFacultyReplySchema, result)]).toEqual([])
    })

    it('restricts both results and total to the requested institution', async () => {
      await seedFaculties(['Engineering'])
      const original = await institutionRepository.findOneByOrFail({ id: body.institutionId })
      const other = await institutionRepository.save(
        institutionRepository.create({
          name: 'Other University',
          type: 'university',
          status: 'active',
          locationId: original.locationId,
        }),
      )
      await facultyRepository.save(facultyRepository.create({ ...body, institutionId: other.id, name: 'Arts' }))

      const result = await list()

      expect(result.data.map(({ name }) => name)).toEqual(['Engineering'])
      expect(result.pagination.total).toBe(1)
      expect((await list({}, other.id)).data.map(({ name }) => name)).toEqual(['Arts'])
    })

    it('returns an empty list for an institution with no matching records', async () => {
      await seedFaculties(['Engineering'])

      const result = await list({}, '00000000-0000-0000-0000-000000000000')

      expect(result.data).toEqual([])
      expect(result.pagination.total).toBe(0)
    })

    it('excludes soft-deleted faculties from results and total', async () => {
      const [deleted] = await seedFaculties(['Arts', 'Engineering'])
      await facultyRepository.softDelete(deleted!.id)

      const result = await list()

      expect(result.data.map(({ name }) => name)).toEqual(['Engineering'])
      expect(result.pagination.total).toBe(1)
      await expect(facultyRepository.count({ withDeleted: true })).resolves.toBe(2)
    })

    it.each(['invalid-uuid', ''])(
      'maps invalid institution UUID %j to bad request and logs the mapped error',
      async (institutionId) => {
        const warn = vi.spyOn(app.log, 'warn')

        await expect(list({}, institutionId)).rejects.toMatchObject({
          statusCode: 400,
          code: 'INVALID_VALUE_FORMAT',
          message: 'A supplied value has an invalid format',
          cause: expect.any(QueryFailedError),
        })
        expect(warn).toHaveBeenCalledExactlyOnceWith({
          code: 'INVALID_VALUE_FORMAT',
          message: 'A supplied value has an invalid format',
        })
      },
    )

    it.each([
      ['40001', 'TRANSACTION_CONFLICT'],
      ['40P01', 'DATABASE_DEADLOCK'],
    ])('maps PostgreSQL %s to a retryable service error', async (driverCode, code) => {
      const failure = new QueryFailedError(
        'SELECT * FROM faculty',
        [],
        Object.assign(new Error('Database transaction failed'), { code: driverCode }),
      )
      vi.spyOn(facultyListQuery, 'queryFacultyListWithCounts').mockRejectedValueOnce(failure)
      const warn = vi.spyOn(app.log, 'warn')
      const message = 'The operation could not be completed; please retry'

      await expect(list()).rejects.toMatchObject({ statusCode: 503, code, message, cause: failure })
      expect(warn).toHaveBeenCalledExactlyOnceWith({ code, message })
    })

    it('propagates an unmapped PostgreSQL error unchanged without logging a mapped warning', async () => {
      const failure = new QueryFailedError(
        'SELECT * FROM faculty',
        [],
        Object.assign(new Error('Database connection lost'), { code: '08006' }),
      )
      vi.spyOn(facultyListQuery, 'queryFacultyListWithCounts').mockRejectedValueOnce(failure)
      const warn = vi.spyOn(app.log, 'warn')

      await expect(list()).rejects.toBe(failure)
      expect(warn).not.toHaveBeenCalled()
    })

    it('propagates non-PostgreSQL failures unchanged without logging a mapped warning', async () => {
      const warn = vi.spyOn(app.log, 'warn')
      const failure = new Error('Faculty query failed')
      vi.spyOn(facultyListQuery, 'queryFacultyListWithCounts').mockRejectedValueOnce(failure)

      await expect(list()).rejects.toBe(failure)
      expect(warn).not.toHaveBeenCalled()
    })

    it('propagates DTO validation failures without logging a mapped warning', async () => {
      const warn = vi.spyOn(app.log, 'warn')
      await facultyRepository.save(facultyRepository.create({ ...body, status: 'invalid-status' }))

      await expect(list()).rejects.toMatchObject({
        statusCode: 500,
        message: 'Faculty has an invalid status',
      })
      expect(warn).not.toHaveBeenCalled()
    })
  })
})
