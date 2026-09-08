import { AppDataSource } from '@/db/data-source'
import { facultyRepository, institutionRepository, locationRepository, userRepository } from '@/models/repositories'
import { CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import Fastify, { type FastifyInstance } from 'fastify'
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
})
