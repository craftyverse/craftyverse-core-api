import { AppDataSource } from '@/db/data-source'
import {
  facultyRepository,
  institutionRepository,
  locationRepository,
  resourceRepository,
  subjectCollectionRepository,
  subjectRepository,
  userRepository,
} from '@/models/repositories'
import type { SubjectEntity } from '@/models/subject.model'
import { CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import Fastify from 'fastify'
import { QueryFailedError } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createSubjectService } from './subject.service'

// Database initialization, migrations, and the test-database guard live in test/setup.ts.
type SubjectInput = CoreTypes.subject.CreateSubjectRequest &
  Pick<SubjectEntity, 'institutionId' | 'createdById' | 'abbreviatedName' | 'themeColor' | 'brandImageAssetId'>

describe('createSubjectService', () => {
  const logger = Fastify({ logger: false }).log
  const service = createSubjectService(logger)
  let body: SubjectInput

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
      abbreviatedName: 'Computing',
      themeColor: '#123456',
      brandImageAssetId: 'image-id',
    }
  })

  afterEach(async () => {
    await truncateFixtures()
  })

  describe('createSubject', () => {
    // Permit deliberately invalid inputs to exercise database constraints at the service boundary.
    const create = (input: object = body) => service.createSubject(input as CoreTypes.subject.CreateSubjectRequest)

    it('persists the subject and returns its relations, optional fields, and ISO timestamps', async () => {
      const warn = vi.spyOn(logger, 'warn')
      const result = await create()
      const persisted = await subjectRepository.findOneByOrFail({ id: result.id })

      expect(persisted).toMatchObject(body)
      expect(result).toMatchObject({
        id: persisted.id,
        name: body.name,
        code: body.code,
        type: body.type,
        status: body.status,
        description: body.description,
        abbreviatedName: body.abbreviatedName,
        themeColor: body.themeColor,
        brandImageAssetId: body.brandImageAssetId,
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
      expect([...Value.Errors(CoreTypes.subject.CreateSubjectReplySchema, result)]).toEqual([])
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
      expect(warn).not.toHaveBeenCalled()
    })

    it('persists omitted optional fields as null and omits them from the response', async () => {
      delete body.description
      delete body.abbreviatedName
      delete body.themeColor
      delete body.brandImageAssetId
      const result = await create()
      const persisted = await subjectRepository.findOneByOrFail({ id: result.id })

      for (const field of ['description', 'abbreviatedName', 'themeColor', 'brandImageAssetId'] as const) {
        expect(persisted[field]).toBeNull()
        expect(result).not.toHaveProperty(field)
      }
      expect(Value.Check(CoreTypes.subject.CreateSubjectReplySchema, result)).toBe(true)
    })

    it('omits explicitly null optional fields from the reply', async () => {
      const optionalFields = {
        description: null,
        abbreviatedName: null,
        themeColor: null,
        brandImageAssetId: null,
      }
      const result = await create({ ...body, ...optionalFields })

      await expect(subjectRepository.findOneByOrFail({ id: result.id })).resolves.toMatchObject(optionalFields)
      for (const field of Object.keys(optionalFields)) {
        expect(result).not.toHaveProperty(field)
      }
      expect([...Value.Errors(CoreTypes.subject.CreateSubjectReplySchema, result)]).toEqual([])
    })

    it('returns the subject creator independently of the faculty creator', async () => {
      const creator = await userRepository.save(
        userRepository.create({
          email: 'subject-author@example.com',
          firstName: 'Grace',
          lastName: 'Hopper',
          role: 'platform-admin',
          status: 'verified',
        }),
      )

      const result = await create({ ...body, createdById: creator.id })

      expect(result.createdBy).toMatchObject({ id: creator.id, email: creator.email })
      expect(result.owningFaculty.createdBy).toMatchObject({
        id: body.createdById,
        email: 'subject-admin@example.com',
      })
      await expect(subjectRepository.findOneByOrFail({ id: result.id })).resolves.toMatchObject({
        createdById: creator.id,
      })
      expect([...Value.Errors(CoreTypes.subject.CreateSubjectReplySchema, result)]).toEqual([])
    })

    it('rejects an owning faculty from another institution without persisting the subject', async () => {
      const institution = await institutionRepository.findOneByOrFail({ id: body.institutionId })
      const otherInstitution = await institutionRepository.save(
        institutionRepository.create({
          name: 'Other University',
          type: 'university',
          status: 'active',
          locationId: institution.locationId,
        }),
      )
      const warn = vi.spyOn(logger, 'warn')

      await expect(create({ ...body, institutionId: otherInstitution.id })).rejects.toMatchObject({
        statusCode: 409,
        code: 'FOREIGN_KEY_CONFLICT',
        cause: expect.any(QueryFailedError),
      })
      expect(warn).toHaveBeenCalledExactlyOnceWith({
        code: 'FOREIGN_KEY_CONFLICT',
        message: 'A related resource does not exist or is still in use',
      })
      await expect(subjectRepository.count()).resolves.toBe(0)
    })

    it('preserves empty optional strings', async () => {
      const optionalFields = { description: '', abbreviatedName: '', themeColor: '', brandImageAssetId: '' }
      const result = await create({ ...body, ...optionalFields })
      expect(result).toMatchObject(optionalFields)
      await expect(subjectRepository.findOneByOrFail({ id: result.id })).resolves.toMatchObject(optionalFields)
    })

    it.each(['COMP101', 'comp101', ' COMP101 '])('rejects duplicate code %s within the institution', async (code) => {
      await create()
      const warn = vi.spyOn(logger, 'warn')
      await expect(create({ ...body, code })).rejects.toMatchObject({
        statusCode: 409,
        code: 'RESOURCE_CONFLICT',
        message: 'Resource already exists',
        cause: expect.any(QueryFailedError),
      })
      expect(warn).toHaveBeenCalledExactlyOnceWith({ code: 'RESOURCE_CONFLICT', message: 'Resource already exists' })
      await expect(subjectRepository.count()).resolves.toBe(1)
    })

    it('allows the same code in another institution', async () => {
      await create()
      const original = await institutionRepository.findOneByOrFail({ id: body.institutionId })
      const other = await institutionRepository.save(
        institutionRepository.create({
          name: 'Other University',
          type: 'university',
          status: 'active',
          locationId: original.locationId,
        }),
      )
      const faculty = await facultyRepository.save(
        facultyRepository.create({
          institutionId: other.id,
          createdById: body.createdById,
          name: 'Other Faculty',
          code: 'OTHER',
          type: 'university',
          status: 'active',
        }),
      )
      const result = await create({ ...body, institutionId: other.id, owningFacultyId: faculty.id })
      expect(result.owningFaculty.institution.id).toBe(other.id)
      await expect(subjectRepository.count()).resolves.toBe(2)
    })

    it('allows reuse of a soft-deleted subject code', async () => {
      const first = await create()
      await subjectRepository.softDelete(first.id)
      const result = await create()
      expect(result.id).not.toBe(first.id)
      await expect(subjectRepository.count()).resolves.toBe(1)
      await expect(subjectRepository.count({ withDeleted: true })).resolves.toBe(2)
    })

    it.each(['institutionId', 'createdById', 'owningFacultyId'])(
      'maps a nonexistent %s to a foreign-key conflict',
      async (field) => {
        const warn = vi.spyOn(logger, 'warn')
        await expect(create({ ...body, [field]: '00000000-0000-0000-0000-000000000000' })).rejects.toMatchObject({
          statusCode: 409,
          code: 'FOREIGN_KEY_CONFLICT',
          cause: expect.any(QueryFailedError),
        })
        expect(warn).toHaveBeenCalledExactlyOnceWith({
          code: 'FOREIGN_KEY_CONFLICT',
          message: 'A related resource does not exist or is still in use',
        })
        await expect(subjectRepository.count()).resolves.toBe(0)
      },
    )

    it.each(['institutionId', 'createdById', 'name', 'code', 'type', 'status'])(
      'maps a null %s to bad request',
      async (field) => {
        await expect(create({ ...body, [field]: null })).rejects.toMatchObject({
          statusCode: 400,
          code: 'REQUIRED_VALUE_MISSING',
          cause: expect.any(QueryFailedError),
        })
        await expect(subjectRepository.count()).resolves.toBe(0)
      },
    )

    it.each(['institutionId', 'createdById', 'owningFacultyId'])(
      'maps an invalid UUID in %s to bad request',
      async (field) => {
        await expect(create({ ...body, [field]: 'invalid' })).rejects.toMatchObject({
          statusCode: 400,
          code: 'INVALID_VALUE_FORMAT',
          cause: expect.any(QueryFailedError),
        })
        await expect(subjectRepository.count()).resolves.toBe(0)
      },
    )

    it('propagates an unmapped database error without logging a mapped warning', async () => {
      const warn = vi.spyOn(logger, 'warn')
      await expect(create({ ...body, code: 'X'.repeat(33) })).rejects.toMatchObject({
        driverError: { code: '22001' },
      })
      expect(warn).not.toHaveBeenCalled()
      await expect(subjectRepository.count()).resolves.toBe(0)
    })

    it('propagates a transformation error after persisting the subject', async () => {
      await userRepository.update(body.createdById, { role: 'invalid-role' })
      const warn = vi.spyOn(logger, 'warn')
      await expect(create()).rejects.toMatchObject({ statusCode: 500, message: 'User does not have a valid role' })
      // The insert has completed before the response is transformed.
      await expect(subjectRepository.count()).resolves.toBe(1)
      expect(warn).not.toHaveBeenCalled()
    })

    it.each(['type', 'status'] as const)(
      'rejects an invalid subject %s when transforming the response',
      async (field) => {
        await expect(create({ ...body, [field]: 'invalid' })).rejects.toMatchObject({
          statusCode: 500,
          message: `Subject has an invalid ${field}: invalid`,
        })
      },
    )
  })

  describe('searchSubject', () => {
    it('finds a faculty subject with resource and collection counts', async () => {
      const subject = await subjectRepository.save(subjectRepository.create(body))
      await resourceRepository.save(
        ['video', 'video', 'document'].map((resourceType, index) =>
          resourceRepository.create({
            subjectId: subject.id,
            ownerUserId: body.createdById,
            title: `Resource ${index + 1}`,
            resourceType,
            status: 'active',
            processingStatus: 'pending',
          }),
        ),
      )
      await subjectCollectionRepository.save(
        subjectCollectionRepository.create({
          subjectId: subject.id,
          institutionId: body.institutionId,
          createdById: body.createdById,
          name: 'Study materials',
        }),
      )

      const queries = vi.spyOn(AppDataSource.logger, 'logQuery')
      const result = await service.searchSubject({
        institutionId: body.institutionId,
        facultyId: body.owningFacultyId,
        q: 'Computing',
        page: 1,
        pageSize: 20,
      })
      expect(queries).toHaveBeenCalledTimes(1)

      expect(result).toMatchObject({
        overallSummary: {
          collectionTotal: 1,
          total: 1,
          byType: { video: 2, document: 1 },
          byProcessingStatus: { pending: 3 },
        },
        data: [
          {
            subject: {
              id: subject.id,
              name: body.name,
              code: body.code,
              abbreviatedName: body.abbreviatedName,
              description: body.description,
              themeColor: body.themeColor,
              brandImageAssetId: body.brandImageAssetId,
              owningFaculty: {
                id: body.owningFacultyId,
                institution: { id: body.institutionId },
              },
              createdBy: { id: body.createdById },
              creationInfo: {
                createdAt: subject.createdAt.toISOString(),
                updatedAt: subject.updatedAt.toISOString(),
                deletedAt: null,
              },
            },
            resourceSummary: { total: 3, byType: { video: 2, document: 1 }, byProcessingStatus: { pending: 3 } },
            collectionCount: 1,
          },
        ],
        pagination: { total: 1, page: 1, pageSize: 20, totalPages: 1 },
      })
      expect([...Value.Errors(CoreTypes.subject.SearchSubjectReplySchema, result)]).toEqual([])
      expect(result).not.toHaveProperty('raw')
      expect(result).not.toHaveProperty('subjects')

      // Totals describe all matches even when the requested page is empty.
      queries.mockClear()
      const nextPage = await service.searchSubject({
        institutionId: body.institutionId,
        facultyId: body.owningFacultyId,
        page: 2,
        pageSize: 1,
      })
      expect(queries).toHaveBeenCalledTimes(1)
      expect(nextPage).toEqual({
        overallSummary: result.overallSummary,
        data: [],
        pagination: { total: 1, page: 2, pageSize: 1, totalPages: 1 },
      })
    })

    it('keeps counts paired with their subjects across pages and summarizes all matching resources', async () => {
      const subjects = await subjectRepository.save([
        subjectRepository.create({ ...body, name: 'Algorithms', code: 'COMP201' }),
        subjectRepository.create({ ...body, name: 'Databases', code: 'COMP202' }),
      ])
      await resourceRepository.save(
        [
          { subjectId: subjects[0]!.id, resourceType: 'video', processingStatus: 'pending' },
          { subjectId: subjects[1]!.id, resourceType: 'document', processingStatus: 'ready' },
          { subjectId: subjects[1]!.id, resourceType: 'document', processingStatus: 'pending' },
        ].map((resource, index) =>
          resourceRepository.create({
            ...resource,
            ownerUserId: body.createdById,
            title: `Resource ${index + 1}`,
            status: 'active',
          }),
        ),
      )
      await subjectCollectionRepository.save(
        subjectCollectionRepository.create({
          subjectId: subjects[1]!.id,
          institutionId: body.institutionId,
          createdById: body.createdById,
          name: 'Database materials',
        }),
      )

      for (const page of [1, 2]) {
        const result = await service.searchSubject({
          institutionId: body.institutionId,
          facultyId: body.owningFacultyId,
          page,
          pageSize: 1,
        })
        expect(result).toMatchObject({
          overallSummary: {
            collectionTotal: 1,
            total: 2,
            byType: { video: 1, document: 2 },
            byProcessingStatus: { pending: 2, ready: 1 },
          },
          data: [
            {
              subject: { id: subjects[page - 1]!.id },
              resourceSummary:
                page === 1
                  ? { total: 1, byType: { video: 1 }, byProcessingStatus: { pending: 1 } }
                  : { total: 2, byType: { document: 2 }, byProcessingStatus: { pending: 1, ready: 1 } },
              collectionCount: page === 1 ? 0 : 1,
            },
          ],
          pagination: { total: 2, page, pageSize: 1, totalPages: 2 },
        })
        expect([...Value.Errors(CoreTypes.subject.SearchSubjectReplySchema, result)]).toEqual([])
      }
    })

    it('rejects missing search parameters and logs the validation failure', async () => {
      const error = vi.spyOn(logger, 'error')
      await expect(
        service.searchSubject(undefined as unknown as CoreTypes.subject.SearchSubjectQueryString),
      ).rejects.toMatchObject({ statusCode: 400, message: 'no query params provided' })
      expect(error).toHaveBeenCalledExactlyOnceWith({ message: 'no query params provided' })
    })

    it('propagates search query validation errors', async () => {
      await expect(service.searchSubject({})).rejects.toMatchObject({
        statusCode: 400,
        message: 'Institution ID or Faculty ID is required',
      })
    })

    it('propagates search DTO transformation errors', async () => {
      await subjectRepository.save(subjectRepository.create(body))
      await userRepository.update(body.createdById, { role: 'invalid-role' })
      await expect(
        service.searchSubject({ institutionId: body.institutionId, facultyId: body.owningFacultyId }),
      ).rejects.toMatchObject({
        statusCode: 500,
        message: 'User does not have a valid role',
      })
    })

    it('returns zero counts for subjects without resources or collections and for an empty search', async () => {
      await subjectRepository.save(subjectRepository.create(body))
      const queries = vi.spyOn(AppDataSource.logger, 'logQuery')
      const result = await service.searchSubject({ institutionId: body.institutionId, facultyId: body.owningFacultyId })
      expect(queries).toHaveBeenCalledTimes(1)
      expect(result.overallSummary).toEqual({ total: 1, collectionTotal: 0, byType: {}, byProcessingStatus: {} })
      expect(result.data).toEqual([
        expect.objectContaining({
          resourceSummary: { total: 0, byType: {}, byProcessingStatus: {} },
          collectionCount: 0,
        }),
      ])
      expect([...Value.Errors(CoreTypes.subject.SearchSubjectReplySchema, result)]).toEqual([])

      queries.mockClear()
      const empty = await service.searchSubject({
        institutionId: body.institutionId,
        facultyId: body.owningFacultyId,
        q: 'no matching subject',
      })
      expect(queries).toHaveBeenCalledTimes(1)
      expect(empty).toEqual({
        overallSummary: { total: 1, collectionTotal: 0, byType: {}, byProcessingStatus: {} },
        data: [],
        pagination: { total: 0, page: 1, pageSize: 20, totalPages: 0 },
      })
    })
  })
})
