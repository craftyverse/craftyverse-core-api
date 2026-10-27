import { AppDataSource } from '@/db/data-source'
import {
  facultyRepository,
  institutionRepository,
  locationRepository,
  subjectRepository,
  userRepository,
} from '@/models/repositories'
import accessTokenRouteLogging from '@/plugins/auth/hooks/auth.hook'
import subjectPlugin from '@/plugins/subject/subject.routes'
import { decorateServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import Fastify, { type FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createSubjectController } from './create-subject.controller'

const headers = { authorization: 'Bearer test-service-token' }

// Use the real route, services, repositories, and migrated test database.
// Initialization and the test-database guard live in test/setup.ts.
describe('createSubjectController through app.inject', () => {
  let app: FastifyInstance
  let body: CoreTypes.subject.CreateSubjectRequest & { institutionId: string; createdById: string }

  const truncateFixtures = () =>
    AppDataSource.query('TRUNCATE TABLE "subject", "institution", "location", "users" RESTART IDENTITY CASCADE')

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
    const creator = await userRepository.save(
      userRepository.create({
        email: 'subject-admin@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        role: 'platform-admin',
        status: 'verified',
      }),
    )
    const faculty = await facultyRepository.save(
      facultyRepository.create({
        institutionId: institution.id,
        createdById: creator.id,
        name: 'Faculty of Computing',
        code: 'COMP',
        type: 'university',
        status: 'active',
      }),
    )
    body = {
      institutionId: institution.id,
      createdById: creator.id,
      owningFacultyId: faculty.id,
      name: 'Introduction to Computing',
      code: 'COMP101',
      type: 'university',
      status: 'active',
      description: 'Computing fundamentals',
    }
    app = Fastify({ logger: false })
    decorateServices(app)
    await app.register(accessTokenRouteLogging, { serviceToken: 'test-service-token' })
    await app.register(subjectPlugin)
    // Bypass schema validation only on this test route to reach the controller's missing-body guard.
    app.post('/subject-without-schema', { config: { requiresAccessToken: true } }, createSubjectController)
    await app.ready()
  })

  afterEach(async () => {
    await app?.close()
    await truncateFixtures()
  })

  const create = (payload: object = body) => app.inject({ method: 'POST', url: '/subject', headers, payload })

  it('returns 200 with the persisted subject, relations, and serialized timestamps', async () => {
    const response = await create()
    expect(response.statusCode).toBe(200)
    const result = response.json<CoreTypes.subject.CreateSubjectReply>()
    expect([...Value.Errors(CoreTypes.subject.CreateSubjectReplySchema, result)]).toEqual([])
    const persisted = await subjectRepository.findOneByOrFail({ id: result.id })
    expect(persisted).toMatchObject(body)
    expect(result).toMatchObject({
      id: persisted.id,
      name: body.name,
      code: body.code,
      type: body.type,
      status: body.status,
      description: body.description,
      owningFaculty: {
        id: body.owningFacultyId,
        name: 'Faculty of Computing',
        code: 'COMP',
        institution: {
          id: body.institutionId,
          name: 'Crafty University',
          location: { city: 'Sydney', timezone: 'Australia/Sydney' },
        },
        createdBy: { id: body.createdById, email: 'subject-admin@example.com' },
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        deletedAt: null,
      },
      createdBy: { id: body.createdById, email: 'subject-admin@example.com', role: 'platform-admin' },
      creationInfo: {
        createdAt: persisted.createdAt.toISOString(),
        updatedAt: persisted.updatedAt.toISOString(),
        deletedAt: null,
      },
    })
    for (const field of [
      'institution',
      'institutionId',
      'owningFacultyId',
      'createdById',
      'courseSubjects',
      'TimestampSchema',
    ])
      expect(result).not.toHaveProperty(field)
    await expect(subjectRepository.count()).resolves.toBe(1)
  })

  it('creates a subject without an optional description', async () => {
    delete body.description
    const response = await create()
    expect(response.statusCode).toBe(200)
    const result = response.json<CoreTypes.subject.CreateSubjectReply>()
    expect(result).not.toHaveProperty('description')
    expect(Value.Check(CoreTypes.subject.CreateSubjectReplySchema, result)).toBe(true)
    await expect(subjectRepository.findOneByOrFail({ id: result.id })).resolves.toMatchObject({ description: null })
  })

  it('preserves an empty description', async () => {
    const response = await create({ ...body, description: '' })
    expect(response.statusCode).toBe(200)
    expect(response.json().description).toBe('')
    await expect(subjectRepository.findOneByOrFail({ id: response.json().id })).resolves.toMatchObject({
      description: '',
    })
  })

  it.each(['name', 'code', 'type', 'status', 'owningFacultyId'] as const)(
    'rejects a missing %s before writing',
    async (field) => {
      const payload: Partial<typeof body> = { ...body }
      delete payload[field]
      const response = await create(payload)
      expect(response.statusCode).toBe(400)
      expect(response.json()).toMatchObject({ code: 'FST_ERR_VALIDATION' })
      await expect(subjectRepository.count()).resolves.toBe(0)
    },
  )

  it('rejects an invalid field type before writing', async () => {
    const response = await create({ ...body, name: { invalid: true } })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ code: 'FST_ERR_VALIDATION' })
    await expect(subjectRepository.count()).resolves.toBe(0)
  })

  it('rejects a missing body through route validation', async () => {
    const response = await app.inject({ method: 'POST', url: '/subject', headers })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ code: 'FST_ERR_VALIDATION' })
    await expect(subjectRepository.count()).resolves.toBe(0)
  })

  it('logs and rejects a missing body when invoked without schema validation', async () => {
    const error = vi.spyOn(app.log, 'error')
    const response = await app.inject({ method: 'POST', url: '/subject-without-schema', headers })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ message: 'No body was provided' })
    expect(error).toHaveBeenCalledWith({ message: 'No body was provided' })
    await expect(subjectRepository.count()).resolves.toBe(0)
  })

  it.each([undefined, 'Bearer wrong-token'])(
    'rejects unauthorized requests (%s) before writing',
    async (authorization) => {
      const response = await app.inject({
        method: 'POST',
        url: '/subject',
        payload: body,
        headers: authorization ? { authorization } : {},
      })
      expect(response.statusCode).toBe(401)
      expect(response.json()).toMatchObject({ message: 'Missing or invalid service token' })
      await expect(subjectRepository.count()).resolves.toBe(0)
    },
  )

  it('returns a conflict for a duplicate code in the institution', async () => {
    expect((await create()).statusCode).toBe(200)
    const response = await create({ ...body, code: ' comp101 ' })
    expect(response.statusCode).toBe(409)
    expect(response.json()).toMatchObject({ code: 'RESOURCE_CONFLICT', message: 'Resource already exists' })
    await expect(subjectRepository.count()).resolves.toBe(1)
  })

  it.each(['institutionId', 'createdById', 'owningFacultyId'])(
    'returns a conflict for a nonexistent %s',
    async (field) => {
      const response = await create({ ...body, [field]: '00000000-0000-0000-0000-000000000000' })
      expect(response.statusCode).toBe(409)
      expect(response.json()).toMatchObject({ code: 'FOREIGN_KEY_CONFLICT' })
      await expect(subjectRepository.count()).resolves.toBe(0)
    },
  )

  it('returns bad request for an invalid foreign-key UUID', async () => {
    const response = await create({ ...body, institutionId: 'invalid' })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ code: 'FST_ERR_VALIDATION' })
    await expect(subjectRepository.count()).resolves.toBe(0)
  })

  it('rejects an owning faculty from another institution before persisting the subject', async () => {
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
    expect(response.statusCode).toBe(409)
    expect(response.json()).toMatchObject({ code: 'FOREIGN_KEY_CONFLICT' })
    await expect(subjectRepository.count()).resolves.toBe(0)
  })

  it('returns bad request when required database foreign keys are omitted', async () => {
    const { name, code, type, status } = body
    const response = await create({ name, code, type, status })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ code: 'FST_ERR_VALIDATION' })
    await expect(subjectRepository.count()).resolves.toBe(0)
  })

  it('returns an unmapped database failure as an internal server error', async () => {
    const response = await create({ ...body, code: 'X'.repeat(33) })
    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({ code: '22001' })
    await expect(subjectRepository.count()).resolves.toBe(0)
  })
})
