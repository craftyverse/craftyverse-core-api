import { AppDataSource } from '@/db/data-source'
import type { AcademicPeriodEntity } from '@/models/academic-period.model'
import {
  facultyRepository,
  institutionRepository,
  locationRepository,
  resourceRepository,
  subjectCollectionRepository,
  subjectRepository,
  userRepository,
} from '@/models/repositories'
import type { SubjectOfferingEntity } from '@/models/subject-offering.model'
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

  describe('retrieveSubject', () => {
    const offeringRepository = AppDataSource.getRepository<SubjectOfferingEntity>('SubjectOfferingEntity')
    const periodRepository = AppDataSource.getRepository<AcademicPeriodEntity>('AcademicPeriodEntity')
    const overviewSchema = CoreTypes.subject.RetireveSubjectReplySchema

    const createOffering = async (subjectId: string, code = 'COMP101-S1') => {
      const period = await periodRepository.save(
        periodRepository.create({
          institutionId: body.institutionId,
          name: 'Semester 1',
          startsOn: new Date('2026-02-01T00:00:00Z'),
          endsOn: new Date('2026-06-01T00:00:00Z'),
        }),
      )
      return offeringRepository.save(
        offeringRepository.create({
          institutionId: body.institutionId,
          subjectId,
          academicPeriodId: period.id,
          code,
          status: 'active',
        }),
      )
    }

    const createResource = async (subjectId: string, subjectOfferingId?: string) =>
      resourceRepository.save(
        resourceRepository.create({
          subjectId,
          ownerUserId: body.createdById,
          title: 'Study notes',
          resourceType: 'document',
          visibility: 'public',
          status: 'active',
          processingStatus: 'ready',
          ...(subjectOfferingId !== undefined && { subjectOfferingId }),
        }),
      )

    it('returns the real DTO with nested relations, serialized timestamps, and only shared resources', async () => {
      const subject = await subjectRepository.save(subjectRepository.create(body))
      const offering = await createOffering(subject.id)
      const period = await periodRepository.findOneByOrFail({ id: offering.academicPeriodId })
      const shared = await createResource(subject.id)
      const processedAt = new Date('2026-10-01T00:00:00Z')
      await resourceRepository.update(shared.id, {
        description: 'Exam preparation',
        sizeBytes: '9007199254740993',
        processedAt,
        metadata: { pages: 12 },
      })
      const offeringResource = await createResource(subject.id, offering.id)
      const other = await subjectRepository.save(subjectRepository.create({ ...body, code: 'OTHER101' }))
      await createOffering(other.id, 'OTHER101-S1')
      await createResource(other.id)

      const result = await service.retrieveSubject({ subjectId: subject.id })

      expect([...Value.Errors(overviewSchema, result)]).toEqual([])
      expect(result.subject).toMatchObject({
        id: subject.id,
        name: body.name,
        code: body.code,
        description: body.description,
        abbreviatedName: body.abbreviatedName,
        themeColor: body.themeColor,
        brandImageAssetId: body.brandImageAssetId,
        createdBy: { id: body.createdById },
        owningFaculty: {
          id: body.owningFacultyId,
          createdBy: { id: body.createdById },
          institution: { id: body.institutionId, location: { city: 'Sydney' } },
        },
        creationInfo: {
          createdAt: subject.createdAt.toISOString(),
          updatedAt: subject.updatedAt.toISOString(),
          deletedAt: null,
        },
      })
      expect(result.recentOfferings).toEqual([
        {
          id: offering.id,
          institutionId: body.institutionId,
          subjectId: subject.id,
          academicPeriodId: period.id,
          code: offering.code,
          status: offering.status,
          TimestampSchema: {
            createdAt: offering.createdAt.toISOString(),
            updatedAt: offering.updatedAt.toISOString(),
            deletedAt: null,
          },
          academicPeriod: {
            id: period.id,
            institutionId: body.institutionId,
            name: period.name,
            startsOn: period.startsOn!.toISOString(),
            endsOn: period.endsOn!.toISOString(),
            TimestampSchema: {
              createdAt: period.createdAt.toISOString(),
              updatedAt: period.updatedAt.toISOString(),
              deletedAt: null,
            },
          },
        },
      ])
      expect(result.sharedResources).toHaveLength(1)
      expect(result.sharedResources?.[0]).toMatchObject({
        id: shared.id,
        subjectId: subject.id,
        ownerUserId: body.createdById,
        title: shared.title,
        description: 'Exam preparation',
        sizeBytes: '9007199254740993',
        processedAt: processedAt.toISOString(),
        metadata: { pages: 12 },
        visibility: 'public',
        resourceType: 'document',
        status: 'active',
        processingStatus: 'ready',
        processingGeneration: 0,
        TimestampSchema: { createdAt: shared.createdAt.toISOString(), updatedAt: expect.any(String), deletedAt: null },
      })
      expect(result.sharedResources?.map((resource) => resource.id)).not.toContain(offeringResource.id)
      for (const field of ['offerings', 'resources', 'institutionId', 'createdById', 'createdAt']) {
        expect(result.subject).not.toHaveProperty(field)
      }
      for (const field of ['subject', 'staff', 'institution'])
        expect(result.recentOfferings?.[0]).not.toHaveProperty(field)
      for (const field of ['subjectOfferingId', 'subject', 'ownerUser', 'createdAt', 'storageKey']) {
        expect(result.sharedResources?.[0]).not.toHaveProperty(field)
      }
    })

    it('returns empty arrays and omits null optional subject fields when there are no related records', async () => {
      const input = { ...body }
      delete input.description
      delete input.abbreviatedName
      delete input.themeColor
      delete input.brandImageAssetId
      const subject = await subjectRepository.save(subjectRepository.create(input))
      const result = await service.retrieveSubject({ subjectId: subject.id })
      expect(result.recentOfferings).toEqual([])
      expect(result.sharedResources).toEqual([])
      for (const field of ['description', 'abbreviatedName', 'themeColor', 'brandImageAssetId']) {
        expect(result.subject).not.toHaveProperty(field)
      }
      expect([...Value.Errors(overviewSchema, result)]).toEqual([])
    })

    it('returns the ten newest offerings and shared resources after joined rows are hydrated', async () => {
      const subject = await subjectRepository.save(subjectRepository.create(body))
      const offeringIds: string[] = []
      const resourceIds: string[] = []
      for (let index = 0; index < 12; index++) {
        const offering = await createOffering(subject.id, `COMP101-${index}`)
        const resource = await createResource(subject.id)
        const createdAt = new Date(Date.UTC(2026, 9, index + 1))
        await offeringRepository.update(offering.id, { createdAt })
        await resourceRepository.update(resource.id, { createdAt })
        offeringIds.push(offering.id)
        resourceIds.push(resource.id)
      }

      const result = await service.retrieveSubject({ subjectId: subject.id })
      expect(result.recentOfferings?.map((offering) => offering.id)).toEqual(offeringIds.slice(2).reverse())
      expect(result.sharedResources?.map((resource) => resource.id)).toEqual(resourceIds.slice(2).reverse())
      expect([...Value.Errors(overviewSchema, result)]).toEqual([])
    })

    it('excludes soft-deleted offerings and resources while keeping the subject', async () => {
      const subject = await subjectRepository.save(subjectRepository.create(body))
      const offering = await createOffering(subject.id)
      const resource = await createResource(subject.id)
      await offeringRepository.softDelete(offering.id)
      await resourceRepository.softDelete(resource.id)
      const result = await service.retrieveSubject({ subjectId: subject.id })
      expect(result.subject.id).toBe(subject.id)
      expect(result.recentOfferings).toEqual([])
      expect(result.sharedResources).toEqual([])
      expect([...Value.Errors(overviewSchema, result)]).toEqual([])
    })

    it('returns 404 for a missing subject', async () => {
      await expect(
        service.retrieveSubject({ subjectId: '00000000-0000-0000-0000-000000000000' }),
      ).rejects.toMatchObject({
        statusCode: 404,
        message: 'No subjects found',
      })
    })

    it('returns 404 for a soft-deleted subject', async () => {
      const subject = await subjectRepository.save(subjectRepository.create(body))
      await subjectRepository.softDelete(subject.id)
      await expect(service.retrieveSubject({ subjectId: subject.id })).rejects.toMatchObject({
        statusCode: 404,
        message: 'No subjects found',
      })
    })

    it('maps an invalid subject UUID to a bad request', async () => {
      await expect(service.retrieveSubject({ subjectId: 'invalid' })).rejects.toMatchObject({
        statusCode: 400,
        code: 'INVALID_VALUE_FORMAT',
        cause: expect.any(QueryFailedError),
      })
    })

    it('propagates errors from the real subject DTO', async () => {
      const subject = await subjectRepository.save(subjectRepository.create(body))
      await userRepository.update(body.createdById, { role: 'invalid-role' })
      const warn = vi.spyOn(logger, 'warn')
      await expect(service.retrieveSubject({ subjectId: subject.id })).rejects.toMatchObject({
        statusCode: 500,
        message: 'User does not have a valid role',
      })
      expect(warn).not.toHaveBeenCalled()
    })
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
