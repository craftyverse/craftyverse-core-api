import { AppDataSource } from '@/db/data-source'
import type { AcademicPeriodEntity } from '@/models/academic-period.model'
import {
  facultyRepository,
  institutionRepository,
  locationRepository,
  resourceRepository,
  subjectRepository,
  userRepository,
} from '@/models/repositories'
import type { SubjectOfferingEntity } from '@/models/subject-offering.model'
import type { SubjectEntity } from '@/models/subject.model'
import accessTokenRouteLogging from '@/plugins/auth/hooks/auth.hook'
import subjectPlugin from '@/plugins/subject/subject.routes'
import { decorateServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import Fastify, { type FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const headers = { authorization: 'Bearer test-service-token' }

// Exercise the real HTTP route, services, and migrated test database.
describe('retrieveSubjectController through app.inject', () => {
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
        email: 'retrieve-admin@example.com',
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

  const periods = AppDataSource.getRepository<AcademicPeriodEntity>('AcademicPeriodEntity')
  const offerings = AppDataSource.getRepository<SubjectOfferingEntity>('SubjectOfferingEntity')

  const retrieve = (subjectId: string) => app.inject({ method: 'GET', url: `/subject/${subjectId}`, headers })

  const readReply = (response: Awaited<ReturnType<typeof retrieve>>) => {
    expect(response.statusCode, response.body).toBe(200)
    const result = response.json<CoreTypes.subject.RetireveSubjectReply>()
    expect([...Value.Errors(CoreTypes.subject.RetireveSubjectReplySchema, result)]).toEqual([])
    return result
  }

  const seedOffering = async (subjectId: string, code = 'COMP101-S1') => {
    const period = await periods.save(
      periods.create({
        institutionId: subjectDefaults.institutionId,
        name: 'Semester 1',
        startsOn: new Date('2026-02-01T00:00:00Z'),
        endsOn: new Date('2026-06-01T00:00:00Z'),
      }),
    )
    return offerings.save(
      offerings.create({
        institutionId: subjectDefaults.institutionId,
        subjectId,
        academicPeriodId: period.id,
        code,
        status: 'active',
        deliveryMode: 'campus',
      }),
    )
  }

  const seedResource = (subjectId: string, subjectOfferingId?: string) =>
    resourceRepository.save(
      resourceRepository.create({
        subjectId,
        ownerUserId: subjectDefaults.createdById,
        title: 'Study notes',
        resourceType: 'document',
        visibility: 'public',
        status: 'active',
        processingStatus: 'ready',
        ...(subjectOfferingId !== undefined && { subjectOfferingId }),
      }),
    )

  it('returns the serialized subject, nested relations, offerings, and only shared resources', async () => {
    const subject = await seedSubject({ description: 'Study algorithms', abbreviatedName: 'Algo' })
    const offering = await seedOffering(subject.id)
    const shared = await seedResource(subject.id)
    await seedResource(subject.id, offering.id)
    const other = await seedSubject({ code: 'OTHER101' })
    await seedOffering(other.id, 'OTHER101-S1')
    await seedResource(other.id)

    const result = readReply(await retrieve(subject.id))

    expect(result.subject).toMatchObject({
      id: subject.id,
      name: 'Algorithms',
      code: 'COMP101',
      description: 'Study algorithms',
      abbreviatedName: 'Algo',
      createdBy: { id: subjectDefaults.createdById, email: 'retrieve-admin@example.com' },
      owningFaculty: {
        id: subjectDefaults.owningFacultyId,
        createdBy: { id: subjectDefaults.createdById },
        institution: { id: subjectDefaults.institutionId, location: { city: 'Sydney' } },
      },
      creationInfo: {
        createdAt: subject.createdAt.toISOString(),
        updatedAt: subject.updatedAt.toISOString(),
        deletedAt: null,
      },
    })
    expect(result.recentOfferings).toHaveLength(1)
    expect(result.recentOfferings?.[0]).toMatchObject({
      id: offering.id,
      subjectId: subject.id,
      academicPeriod: {
        id: offering.academicPeriodId,
        name: 'Semester 1',
        startsOn: '2026-02-01T00:00:00.000Z',
        endsOn: '2026-06-01T00:00:00.000Z',
      },
      deliveryMode: 'campus',
    })
    expect(result.sharedResources).toHaveLength(1)
    expect(result.sharedResources?.[0]).toMatchObject({
      id: shared.id,
      subjectId: subject.id,
      title: 'Study notes',
      visibility: 'public',
      TimestampSchema: { createdAt: shared.createdAt.toISOString(), deletedAt: null },
    })
    for (const field of ['offerings', 'resources', 'createdById', 'institutionId', 'createdAt']) {
      expect(result.subject).not.toHaveProperty(field)
    }
    expect(result.sharedResources?.[0]).not.toHaveProperty('subjectOfferingId')
  })

  it('returns empty arrays for a subject without offerings or shared resources', async () => {
    const subject = await seedSubject()
    const result = readReply(await retrieve(subject.id))
    expect(result.subject.id).toBe(subject.id)
    expect(result.recentOfferings).toEqual([])
    expect(result.sharedResources).toEqual([])
    expect(result.subject).not.toHaveProperty('description')
  })

  it('returns the ten newest offerings and shared resources without duplicates from joined rows', async () => {
    const subject = await seedSubject()
    const offeringIds: string[] = []
    const resourceIds: string[] = []
    for (let index = 0; index < 12; index++) {
      const offering = await seedOffering(subject.id, `COMP101-${index}`)
      const resource = await seedResource(subject.id)
      const createdAt = new Date(Date.UTC(2026, 9, index + 1))
      await offerings.update(offering.id, { createdAt })
      await resourceRepository.update(resource.id, { createdAt })
      offeringIds.push(offering.id)
      resourceIds.push(resource.id)
    }

    const result = readReply(await retrieve(subject.id))
    expect(result.recentOfferings?.map((offering) => offering.id)).toEqual(offeringIds.slice(2).reverse())
    expect(result.sharedResources?.map((resource) => resource.id)).toEqual(resourceIds.slice(2).reverse())
  })

  it('excludes deleted offerings and resources while retaining active related records', async () => {
    const subject = await seedSubject()
    const activeOffering = await seedOffering(subject.id)
    const deletedOffering = await seedOffering(subject.id, 'COMP101-DELETED')
    const activeResource = await seedResource(subject.id)
    const deletedResource = await seedResource(subject.id)
    await offerings.softDelete(deletedOffering.id)
    await resourceRepository.softDelete(deletedResource.id)

    const result = readReply(await retrieve(subject.id))
    expect(result.recentOfferings?.map((offering) => offering.id)).toEqual([activeOffering.id])
    expect(result.sharedResources?.map((resource) => resource.id)).toEqual([activeResource.id])
  })

  it('returns 404 for a missing subject', async () => {
    const response = await retrieve('00000000-0000-0000-0000-000000000000')
    expect(response.statusCode).toBe(404)
    expect(response.json()).toMatchObject({ message: 'No subjects found' })
  })

  it('returns 404 for a deleted subject even when it has related records', async () => {
    const subject = await seedSubject()
    await seedOffering(subject.id)
    await seedResource(subject.id)
    await subjectRepository.softDelete(subject.id)
    const response = await retrieve(subject.id)
    expect(response.statusCode).toBe(404)
    expect(response.json()).toMatchObject({ message: 'No subjects found' })
  })

  it('maps an invalid subject UUID to a bad request', async () => {
    const response = await retrieve('invalid')
    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      code: 'INVALID_VALUE_FORMAT',
      message: 'A supplied value has an invalid format',
    })
  })

  it.each([undefined, 'Bearer wrong-token'])(
    'rejects unauthorized requests (%s) before querying',
    async (authorization) => {
      const subject = await seedSubject()
      const queries = vi.spyOn(AppDataSource.logger, 'logQuery')
      const response = await app.inject({
        method: 'GET',
        url: `/subject/${subject.id}`,
        headers: authorization ? { authorization } : {},
      })
      expect(response.statusCode).toBe(401)
      expect(response.json()).toMatchObject({ message: 'Missing or invalid service token' })
      expect(queries).not.toHaveBeenCalled()
    },
  )

  it('returns 500 if the repository fails', async () => {
    const subject = await seedSubject()
    vi.spyOn(subjectRepository, 'createQueryBuilder').mockImplementationOnce(() => {
      throw new Error('Subject query failed')
    })
    const response = await retrieve(subject.id)
    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({ message: 'Subject query failed' })
  })
})
