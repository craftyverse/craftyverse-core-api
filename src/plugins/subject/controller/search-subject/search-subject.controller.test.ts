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
import type { SubjectOfferingStaffEntity } from '@/models/subject-offering-staff.model'
import type { SubjectOfferingEntity } from '@/models/subject-offering.model'
import type { SubjectEntity } from '@/models/subject.model'
import accessTokenRouteLogging from '@/plugins/auth/hooks/auth.hook'
import subjectPlugin from '@/plugins/subject/subject.routes'
import { decorateServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import Fastify, { type FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { searchSubjectController } from './search-subject.controller'

const headers = { authorization: 'Bearer test-service-token' }

// Exercise the real HTTP route, services, and migrated test database.
describe('searchSubjectController through app.inject', () => {
  let app: FastifyInstance
  let subjectDefaults: Pick<SubjectEntity, 'institutionId' | 'owningFacultyId' | 'createdById' | 'type' | 'status'>

  const truncateFixtures = () =>
    AppDataSource.query('TRUNCATE TABLE "subject", "institution", "location", "users" RESTART IDENTITY CASCADE')

  beforeEach(async () => {
    await truncateFixtures()
    const location = await locationRepository.save(
      locationRepository.create({ city: 'Sydney', state: 'NSW', country: 'Australia', timezone: 'Australia/Sydney' }),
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
        email: 'search-admin@example.com',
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
        name: 'Computing',
        code: 'COMP',
        type: 'university',
        status: 'active',
      }),
    )
    subjectDefaults = {
      institutionId: institution.id,
      owningFacultyId: faculty.id,
      createdById: creator.id,
      type: 'university',
      status: 'active',
    }

    app = Fastify({ logger: false })
    decorateServices(app)
    await app.register(accessTokenRouteLogging, { serviceToken: 'test-service-token' })
    await app.register(subjectPlugin)
    await app.ready()
  })

  afterEach(async () => {
    await app?.close()
    await truncateFixtures()
  })

  const seedSubject = (fields: Partial<SubjectEntity> = {}) =>
    subjectRepository.save(
      subjectRepository.create({ ...subjectDefaults, name: 'Algorithms', code: 'COMP101', ...fields }),
    )

  const search = (query: Record<string, string> = {}) =>
    app.inject({
      method: 'GET',
      url: '/subject',
      headers,
      query: { institutionId: subjectDefaults.institutionId, facultyId: subjectDefaults.owningFacultyId!, ...query },
    })

  const readReply = (response: Awaited<ReturnType<typeof search>>) => {
    expect(response.statusCode, response.body).toBe(200)
    const result = response.json<CoreTypes.subject.SearchSubjectReply>()
    expect([...Value.Errors(CoreTypes.subject.SearchSubjectReplySchema, result)]).toEqual([])
    return result
  }

  const seedResource = (subjectId: string, resourceType = 'video', processingStatus = 'pending') =>
    resourceRepository.save(
      resourceRepository.create({
        subjectId,
        ownerUserId: subjectDefaults.createdById,
        title: 'Study resource',
        resourceType,
        processingStatus,
        status: 'active',
      }),
    )

  it('returns serialized subjects, relations, summaries, and default pagination in one SQL query', async () => {
    const subject = await seedSubject({ description: 'Study algorithms', abbreviatedName: 'Algo' })
    await seedResource(subject.id)
    await seedResource(subject.id, 'document', 'ready')
    await subjectCollectionRepository.save(
      subjectCollectionRepository.create({
        subjectId: subject.id,
        institutionId: subjectDefaults.institutionId,
        createdById: subjectDefaults.createdById,
        name: 'Study materials',
      }),
    )
    const queries = vi.spyOn(AppDataSource.logger, 'logQuery')

    const result = readReply(await search())

    expect(queries).toHaveBeenCalledTimes(1)
    expect(result).toMatchObject({
      overallSummary: {
        total: 1,
        collectionTotal: 1,
        byType: { video: 1, document: 1 },
        byProcessingStatus: { pending: 1, ready: 1 },
      },
      data: [
        {
          subject: {
            id: subject.id,
            name: 'Algorithms',
            description: 'Study algorithms',
            abbreviatedName: 'Algo',
            createdBy: { id: subjectDefaults.createdById, email: 'search-admin@example.com' },
            owningFaculty: {
              id: subjectDefaults.owningFacultyId,
              institution: { id: subjectDefaults.institutionId, location: { city: 'Sydney' } },
            },
            creationInfo: {
              createdAt: subject.createdAt.toISOString(),
              updatedAt: subject.updatedAt.toISOString(),
              deletedAt: null,
            },
          },
          resourceSummary: {
            total: 2,
            byType: { video: 1, document: 1 },
            byProcessingStatus: { pending: 1, ready: 1 },
          },
          collectionCount: 1,
        },
      ],
      pagination: { total: 1, page: 1, pageSize: 20, totalPages: 1 },
    })
    expect(result.data).toHaveLength(1)
    expect(result).not.toHaveProperty('raw')
    expect(result).not.toHaveProperty('subjects')
    expect(result.data[0]!.subject).not.toHaveProperty('createdById')
  })

  it('counts processing statuses per subject across resource types, excluding deleted resources', async () => {
    const subject = await seedSubject()
    const emptySubject = await seedSubject({ name: 'Databases', code: 'COMP202' })
    await seedResource(subject.id, 'video', 'pending_review')
    await seedResource(subject.id, 'document', 'pending_review')
    await seedResource(subject.id, 'video', 'ready')
    const deletedResource = await seedResource(subject.id, 'video', 'pending_review')
    await resourceRepository.softDelete(deletedResource.id)

    const result = readReply(await search())

    expect(result.data.map((item) => ({ id: item.subject.id, ...item.resourceSummary }))).toEqual([
      {
        id: subject.id,
        total: 3,
        byType: { video: 2, document: 1 },
        byProcessingStatus: { pending_review: 2, ready: 1 },
      },
      { id: emptySubject.id, total: 0, byType: {}, byProcessingStatus: {} },
    ])
  })

  it('keeps summaries across sorted pages, including a page beyond the final result', async () => {
    const bravo = await seedSubject({ name: 'Databases', code: 'COMP202' })
    const alpha = await seedSubject()
    await seedResource(alpha.id)
    await seedResource(bravo.id, 'document', 'ready')
    await seedResource(bravo.id, 'document', 'ready')
    await subjectCollectionRepository.save(
      subjectCollectionRepository.create({
        subjectId: bravo.id,
        institutionId: subjectDefaults.institutionId,
        createdById: subjectDefaults.createdById,
        name: 'Database materials',
      }),
    )

    for (const page of [1, 2, 3]) {
      const queries = vi.spyOn(AppDataSource.logger, 'logQuery').mockClear()
      const result = readReply(await search({ page: String(page), pageSize: '1' }))
      expect(queries).toHaveBeenCalledTimes(1)
      expect(result.overallSummary).toEqual({
        collectionTotal: 1,
        total: 2,
        byType: { video: 1, document: 2 },
        byProcessingStatus: { pending: 1, ready: 2 },
      })
      expect(result.pagination).toEqual({ total: 2, page, pageSize: 1, totalPages: 2 })
      expect(result.data.map((item) => item.subject.id)).toEqual(page === 3 ? [] : [page === 1 ? alpha.id : bravo.id])
      if (page < 3) {
        expect(result.data[0]!.resourceSummary.total).toBe(page === 1 ? 1 : 2)
        expect(result.data[0]!.resourceSummary.byProcessingStatus).toEqual(page === 1 ? { pending: 1 } : { ready: 2 })
      }
    }
  })

  it.each(['name', 'code', 'abbreviatedName', 'description'] as const)(
    'searches %s case-insensitively with surrounding whitespace',
    async (field) => {
      const subject = await seedSubject({ [field]: 'Needle' })
      await seedSubject({ name: 'Unrelated', code: 'OTHER' })
      const result = readReply(await search({ q: '  nEeDlE  ' }))
      expect(result.data.map((item) => item.subject.id)).toEqual([subject.id])
      expect(result.pagination.total).toBe(1)
    },
  )

  it('retains scope-wide summaries for keyword searches, empty matches, and empty pages in one SQL query', async () => {
    const matching = await seedSubject({ name: 'Algorithms', code: 'COMP101' })
    const other = await seedSubject({ name: 'Databases', code: 'COMP202' })
    await seedResource(matching.id)
    await seedResource(other.id, 'document', 'ready')
    await subjectCollectionRepository.save(
      subjectCollectionRepository.create({
        subjectId: other.id,
        institutionId: subjectDefaults.institutionId,
        createdById: subjectDefaults.createdById,
        name: 'Database materials',
      }),
    )
    const summary = readReply(await search()).overallSummary

    for (const query of [
      { q: 'Algorithms', page: '1' },
      { q: 'Algorithms', page: '2' },
      { q: 'No matches', page: '1' },
    ]) {
      const queries = vi.spyOn(AppDataSource.logger, 'logQuery').mockClear()
      const result = readReply(await search({ ...query, pageSize: '1' }))
      expect(queries).toHaveBeenCalledTimes(1)
      expect(result.overallSummary).toEqual(summary)
      expect(result.overallSummary).toMatchObject({ total: 2, collectionTotal: 1 })
      expect(result.pagination.total).toBe(query.q === 'No matches' ? 0 : 1)
      expect(result.data.map((item) => item.subject.id)).toEqual(
        query.q === 'Algorithms' && query.page === '1' ? [matching.id] : [],
      )
    }
  })

  it.each(['%', '_', '\\'])('treats the search character %s literally', async (character) => {
    const subject = await seedSubject({ name: `Contains ${character}` })
    await seedSubject({ name: 'Unrelated', code: 'OTHER' })
    const result = readReply(await search({ q: character }))
    expect(result.data.map((item) => item.subject.id)).toEqual([subject.id])
  })

  it.each(['', '   '])('treats an empty or whitespace keyword as no keyword filter: %j', async (q) => {
    await seedSubject()
    expect(readReply(await search({ q })).data).toHaveLength(1)
  })

  it('excludes other faculties and soft-deleted subjects from both results and summaries', async () => {
    const active = await seedSubject()
    const deleted = await seedSubject({ name: 'Deleted', code: 'DELETED' })
    await subjectRepository.softDelete(deleted.id)
    const otherFaculty = await facultyRepository.save(
      facultyRepository.create({
        institutionId: subjectDefaults.institutionId,
        createdById: subjectDefaults.createdById,
        name: 'Arts',
        code: 'ART',
        type: 'university',
        status: 'active',
      }),
    )
    const other = await seedSubject({ name: 'Arts', code: 'ART101', owningFacultyId: otherFaculty.id })
    for (const subject of [active, deleted, other]) await seedResource(subject.id)

    const result = readReply(await search())
    expect(result.data.map((item) => item.subject.id)).toEqual([active.id])
    expect(result.overallSummary).toEqual({
      total: 1,
      collectionTotal: 0,
      byType: { video: 1 },
      byProcessingStatus: { pending: 1 },
    })
    expect(result.pagination.total).toBe(1)

    const queries = vi.spyOn(AppDataSource.logger, 'logQuery')
    const facultyResult = readReply(
      await app.inject({
        method: 'GET',
        url: '/subject',
        headers,
        query: { facultyId: subjectDefaults.owningFacultyId! },
      }),
    )
    expect(queries).toHaveBeenCalledTimes(1)
    expect(facultyResult).toEqual(result)

    const institution = await institutionRepository.findOneByOrFail({ id: subjectDefaults.institutionId })
    const otherInstitution = await institutionRepository.save(
      institutionRepository.create({
        name: 'Other University',
        type: 'university',
        status: 'active',
        locationId: institution.locationId,
      }),
    )
    const outsideFaculty = await facultyRepository.save(
      facultyRepository.create({
        institutionId: otherInstitution.id,
        createdById: subjectDefaults.createdById,
        name: 'Outside faculty',
        code: 'OUT',
        type: 'university',
        status: 'active',
      }),
    )
    const outside = await seedSubject({
      institutionId: otherInstitution.id,
      owningFacultyId: outsideFaculty.id,
      name: 'Outside',
      code: 'OUT101',
    })
    await seedResource(outside.id)

    const institutionResult = readReply(
      await app.inject({
        method: 'GET',
        url: '/subject',
        headers,
        query: { institutionId: subjectDefaults.institutionId },
      }),
    )
    expect(institutionResult.data.map((item) => item.subject.id)).toEqual([active.id, other.id])
    expect(institutionResult.pagination.total).toBe(2)
    expect(institutionResult.overallSummary).toEqual({
      collectionTotal: 0,
      total: 2,
      byType: { video: 2 },
      byProcessingStatus: { pending: 2 },
    })
    expect(readReply(await search({ institutionId: otherInstitution.id })).data).toEqual([])
  })

  it('counts all faculty subjects without resources independently of search filters', async () => {
    await seedSubject()
    await seedSubject({ name: 'Databases', code: 'COMP202' })

    for (const query of [{}, { q: 'Algorithms' }, { q: 'No matches' }, { page: '3', pageSize: '1' }]) {
      const result = readReply(
        await app.inject({
          method: 'GET',
          url: '/subject',
          headers,
          query: { facultyId: subjectDefaults.owningFacultyId!, ...query },
        }),
      )
      expect(result.overallSummary).toEqual({
        total: 2,
        collectionTotal: 0,
        byType: {},
        byProcessingStatus: {},
      })
      expect(result.pagination.total).toBe(query.q === 'No matches' ? 0 : query.q === 'Algorithms' ? 1 : 2)
    }
  })

  it('ignores deleted resources and collections while retaining subjects with zero counts', async () => {
    const subject = await seedSubject()
    const resource = await seedResource(subject.id)
    await resourceRepository.softDelete(resource.id)
    const collection = await subjectCollectionRepository.save(
      subjectCollectionRepository.create({
        subjectId: subject.id,
        institutionId: subjectDefaults.institutionId,
        createdById: subjectDefaults.createdById,
        name: 'Deleted materials',
      }),
    )
    await subjectCollectionRepository.softDelete(collection.id)

    const result = readReply(await search())
    expect(result.data).toMatchObject([
      {
        subject: { id: subject.id },
        resourceSummary: { total: 0, byType: {}, byProcessingStatus: {} },
        collectionCount: 0,
      },
    ])
    expect(result.overallSummary).toEqual({ total: 1, collectionTotal: 0, byType: {}, byProcessingStatus: {} })
  })

  it.each([{}, { q: 'No matches' }, { facultyId: '00000000-0000-0000-0000-000000000000' }])(
    'returns an empty response for %j',
    async (query) => {
      if (Object.keys(query).length) await seedSubject()
      const queries = vi.spyOn(AppDataSource.logger, 'logQuery')
      const result = readReply(await search(query))
      expect(queries).toHaveBeenCalledTimes(1)
      expect(result).toEqual({
        data: [],
        overallSummary: {
          total: query.q === 'No matches' ? 1 : 0,
          collectionTotal: 0,
          byType: {},
          byProcessingStatus: {},
        },
        pagination: { total: 0, page: 1, pageSize: 20, totalPages: 0 },
      })
    },
  )

  it.each(['page=0', 'page=-1', 'page=1.5', 'page=abc', 'pageSize=0', 'pageSize=101', 'pageSize=1.5', 'pageSize=abc'])(
    'rejects invalid pagination before querying: %s',
    async (query) => {
      const queries = vi.spyOn(AppDataSource.logger, 'logQuery')
      const response = await app.inject({
        method: 'GET',
        url: `/subject?institutionId=${subjectDefaults.institutionId}&facultyId=${subjectDefaults.owningFacultyId}&${query}`,
        headers,
      })
      expect(response.statusCode).toBe(400)
      expect(response.json()).toMatchObject({ code: 'FST_ERR_VALIDATION' })
      expect(queries).not.toHaveBeenCalled()
    },
  )

  it('rejects missing institution and faculty IDs', async () => {
    const queries = vi.spyOn(AppDataSource.logger, 'logQuery')
    const response = await app.inject({ method: 'GET', url: '/subject', headers })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ message: 'Institution ID or Faculty ID is required' })
    expect(queries).not.toHaveBeenCalled()
  })

  it.each([undefined, 'Bearer wrong-token'])(
    'rejects unauthorized requests (%s) before querying',
    async (authorization) => {
      const queries = vi.spyOn(AppDataSource.logger, 'logQuery')
      const response = await app.inject({
        method: 'GET',
        url: '/subject',
        query: { institutionId: subjectDefaults.institutionId, facultyId: subjectDefaults.owningFacultyId! },
        headers: authorization ? { authorization } : {},
      })
      expect(response.statusCode).toBe(401)
      expect(response.json()).toMatchObject({ message: 'Missing or invalid service token' })
      expect(queries).not.toHaveBeenCalled()
    },
  )

  it('returns an internal server error if the repository fails', async () => {
    vi.spyOn(subjectRepository, 'createQueryBuilder').mockImplementationOnce(() => {
      throw new Error('Subject query failed')
    })
    const response = await search()
    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({ message: 'Subject query failed' })
  })

  // Fastify always supplies a query object, so invoke the defensive guard directly.
  it.each([undefined, null])('logs and rejects a %s query before resolving services', async (query) => {
    const error = vi.spyOn(app.log, 'error')
    const request = { query, log: app.log } as unknown as Parameters<typeof searchSubjectController>[0]
    const reply = {} as Parameters<typeof searchSubjectController>[1]
    await expect(searchSubjectController(request, reply)).rejects.toMatchObject({
      statusCode: 400,
      message: 'Missing query parameters',
    })
    expect(error).toHaveBeenCalledExactlyOnceWith({ message: 'Missing query parameters' })
  })

  describe('offering filters', () => {
    const periods = AppDataSource.getRepository<AcademicPeriodEntity>('AcademicPeriodEntity')
    const offerings = AppDataSource.getRepository<SubjectOfferingEntity>('SubjectOfferingEntity')
    const staff = AppDataSource.getRepository<SubjectOfferingStaffEntity>('SubjectOfferingStaffEntity')

    it.each(['semester', 'offeringYear', 'subjectLecturer', 'combined'] as const)('filters by %s', async (filter) => {
      const matching = await seedSubject()
      const other = await seedSubject({ name: 'No offerings', code: 'NONE' })
      await seedResource(matching.id)
      await seedResource(other.id, 'document', 'ready')
      const period = await periods.save(
        periods.create({
          institutionId: subjectDefaults.institutionId,
          name: 'Semester 1',
          startsOn: new Date('2026-02-01T00:00:00Z'),
          endsOn: new Date('2026-06-01T00:00:00Z'),
        }),
      )
      const offering = await offerings.save(
        offerings.create({
          institutionId: subjectDefaults.institutionId,
          subjectId: matching.id,
          academicPeriodId: period.id,
          code: 'COMP101-2026',
          status: 'active',
          deliveryMode: 'campus',
        }),
      )
      await staff.save(
        staff.create({
          institutionId: subjectDefaults.institutionId,
          subjectOfferingId: offering.id,
          userId: subjectDefaults.createdById,
          role: 'lecturer',
        }),
      )
      const filters = { semester: 'Semester 1', offeringYear: '2026', subjectLecturer: subjectDefaults.createdById }
      const query = filter === 'combined' ? filters : { [filter]: filters[filter] }
      const summary = readReply(await search()).overallSummary
      const queries = vi.spyOn(AppDataSource.logger, 'logQuery').mockClear()
      const result = readReply(await search(query))
      expect(queries).toHaveBeenCalledTimes(1)
      expect(result.overallSummary).toEqual(summary)
      expect(result.overallSummary.total).toBe(2)
      expect(result.data.map((item) => item.subject.id)).toEqual([matching.id])
      expect(result.pagination.total).toBe(1)
    })
  })
})
