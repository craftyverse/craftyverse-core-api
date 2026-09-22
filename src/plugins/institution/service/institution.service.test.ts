import { AppDataSource } from '@/db/data-source'
import { facultyRepository, institutionRepository, locationRepository, userRepository } from '@/models/repositories'
import { CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import Fastify from 'fastify'
import { QueryFailedError } from 'typeorm'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createInstitutionService } from './institution.service'

const truncateInstitutions = async () => {
  await AppDataSource.query('TRUNCATE TABLE "institution", "location", "users" RESTART IDENTITY CASCADE')
}

const createLocation = async (city = 'Sydney') =>
  locationRepository.save(
    locationRepository.create({
      city,
      state: city === 'Sydney' ? 'NSW' : 'VIC',
      country: 'Australia',
      timezone: city === 'Sydney' ? 'Australia/Sydney' : 'Australia/Melbourne',
    }),
  )

const createSubject = () => {
  const logger = Fastify({ logger: false }).log

  return {
    service: createInstitutionService(logger),
    warn: vi.spyOn(logger, 'warn'),
  }
}

describe('createInstitutionService', () => {
  beforeAll(async () => {
    const testDatabaseUrl = process.env.DATABASE_URL?.trim()

    if (!testDatabaseUrl?.includes('_test')) {
      throw new Error(`Refusing to run institution tests against a non-test database: ${testDatabaseUrl}`)
    }

    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize()
      await AppDataSource.runMigrations()
    }

    await truncateInstitutions()
  })

  afterEach(async () => {
    await truncateInstitutions()
  })

  afterAll(async () => {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy()
    }
  })

  describe('FUNCTION - createInstitution', () => {
    it('creates and persists a draft institution even when active status is requested', async () => {
      const location = await createLocation()
      const { service, warn } = createSubject()

      const result = await service.createInstitution({
        name: 'Crafty University',
        type: 'university',
        locationId: location.id,
        website: 'https://www.crafty.edu.au',
        domain: 'crafty.edu.au',
        logoAssetId: 'logo-asset',
        brandImageAssetId: 'brand-image-asset',
        primaryBrandColor: '#123456',
        secondaryBrandColor: '#ABCDEF',
        status: 'active',
      })

      expect(result).toMatchObject({
        id: expect.any(String),
        name: 'Crafty University',
        type: 'university',
        website: 'https://www.crafty.edu.au',
        domain: 'crafty.edu.au',
        logoAssetId: 'logo-asset',
        brandImageAssetId: 'brand-image-asset',
        primaryBrandColor: '#123456',
        secondaryBrandColor: '#ABCDEF',
        status: 'draft',
        location: {
          id: location.id,
          city: 'Sydney',
          state: 'NSW',
          country: 'Australia',
          timezone: 'Australia/Sydney',
        },
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        deletedAt: null,
      })

      const persistedInstitution = await institutionRepository.findOneByOrFail({ id: result.id })

      expect(persistedInstitution).toMatchObject({
        name: 'Crafty University',
        type: 'university',
        locationId: location.id,
        website: 'https://www.crafty.edu.au',
        domain: 'crafty.edu.au',
        logoAssetId: 'logo-asset',
        brandImageAssetId: 'brand-image-asset',
        primaryBrandColor: '#123456',
        secondaryBrandColor: '#ABCDEF',
        status: 'draft',
      })
      expect(result.createdAt).toBe(persistedInstitution.createdAt.toISOString())
      expect(result.updatedAt).toBe(persistedInstitution.updatedAt.toISOString())
      expect(warn).not.toHaveBeenCalled()
    })

    it('maps a case-insensitive duplicate name at the same location to a conflict', async () => {
      const location = await createLocation()
      const { service, warn } = createSubject()

      await service.createInstitution({
        name: 'Crafty University',
        type: 'university',
        locationId: location.id,
        status: 'active',
      })

      await expect(
        service.createInstitution({
          name: 'CRAFTY UNIVERSITY',
          type: 'university',
          locationId: location.id,
          status: 'active',
        }),
      ).rejects.toMatchObject({
        statusCode: 409,
        code: 'INSTITUTION_NAME_CONFLICT',
        message: 'An institution with this name already exists at this location',
      })

      await expect(institutionRepository.count()).resolves.toBe(1)
      expect(warn).toHaveBeenCalledWith({
        code: 'INSTITUTION_NAME_CONFLICT',
        message: 'An institution with this name already exists at this location',
      })
    })

    it('maps a case-insensitive duplicate domain across locations to a conflict', async () => {
      const firstLocation = await createLocation('Sydney')
      const secondLocation = await createLocation('Melbourne')
      const { service, warn } = createSubject()

      await service.createInstitution({
        name: 'Crafty University',
        type: 'university',
        locationId: firstLocation.id,
        domain: 'crafty.edu.au',
        status: 'active',
      })

      await expect(
        service.createInstitution({
          name: 'Crafty Institute',
          type: 'vocational',
          locationId: secondLocation.id,
          domain: 'CRAFTY.EDU.AU',
          status: 'active',
        }),
      ).rejects.toMatchObject({
        statusCode: 409,
        code: 'INSTITUTION_DOMAIN_CONFLICT',
        message: 'An institution with this domain already exists',
      })

      await expect(institutionRepository.count()).resolves.toBe(1)
      expect(warn).toHaveBeenCalledWith({
        code: 'INSTITUTION_DOMAIN_CONFLICT',
        message: 'An institution with this domain already exists',
      })
    })

    it('maps a failed insert with a missing location to a foreign key conflict', async () => {
      const { service, warn } = createSubject()

      await expect(
        service.createInstitution({
          name: 'Missing Location University',
          type: 'university',
          locationId: '00000000-0000-0000-0000-000000000000',
          status: 'active',
        }),
      ).rejects.toMatchObject({
        statusCode: 409,
        code: 'FOREIGN_KEY_CONFLICT',
        message: 'A related resource does not exist or is still in use',
      })

      await expect(institutionRepository.count()).resolves.toBe(0)
      expect(warn).toHaveBeenCalledWith({
        code: 'FOREIGN_KEY_CONFLICT',
        message: 'A related resource does not exist or is still in use',
      })
    })
  })

  describe('FUNCTION - updateInstitution', () => {
    const seed = async (name = 'Original University', city = 'Sydney', domain = 'original.edu.au') => {
      const location = await createLocation(city)
      const institution = await institutionRepository.save(
        institutionRepository.create({
          name,
          type: 'university',
          status: 'draft',
          locationId: location.id,
          website: 'https://original.edu.au',
          domain,
          updatedAt: new Date('2020-01-01T00:00:00.000Z'),
        }),
      )
      return { institution, location, param: { institutionId: institution.id } }
    }

    it('persists every editable field and returns the institution response with its location', async () => {
      const { institution, location, param } = await seed()
      const { service, warn } = createSubject()
      const fields = {
        name: 'Updated Institute',
        type: 'vocational' as const,
        website: 'https://updated.edu.au',
        domain: 'updated.edu.au',
        logoAssetId: 'updated-logo',
        brandImageAssetId: 'updated-brand-image',
        primaryBrandColor: '#123456',
        secondaryBrandColor: '#ABCDEF',
        status: 'active' as const,
      }

      const result = await service.updateInstitution({ param, request: fields })
      const persisted = await institutionRepository.findOneByOrFail({ id: institution.id })

      expect(persisted).toMatchObject({ ...fields, id: institution.id, locationId: location.id })
      expect(persisted.createdAt).toEqual(institution.createdAt)
      expect(persisted.updatedAt.getTime()).toBeGreaterThan(institution.updatedAt.getTime())
      expect(result).toMatchObject({
        ...fields,
        id: institution.id,
        location: { id: location.id, city: location.city },
        facultyCount: 0,
        createdAt: institution.createdAt.toISOString(),
        updatedAt: persisted.updatedAt.toISOString(),
        deletedAt: null,
      })
      expect(result).not.toHaveProperty('location_id')
      expect(warn).not.toHaveBeenCalled()
    })

    it('updates only the requested institution and preserves omitted fields', async () => {
      const { institution, param } = await seed()
      const { institution: other } = await seed('Other University', 'Melbourne', 'other.edu.au')
      const { service } = createSubject()

      await service.updateInstitution({ param, request: { status: 'pending_review' } })

      const persisted = await institutionRepository.findOneByOrFail({ id: institution.id })
      expect(persisted).toEqual({ ...institution, status: 'pending_review', updatedAt: expect.any(Date) })
      await expect(institutionRepository.findOneByOrFail({ id: other.id })).resolves.toEqual(other)
    })

    it('ignores the body ID, nested location, and timestamps without mutating the request', async () => {
      const { institution, location, param } = await seed()
      const { institution: other, location: otherLocation } = await seed(
        'Other University',
        'Melbourne',
        'other.edu.au',
      )
      const request: CoreTypes.institution.UpdateInstitutionRequest = {
        id: other.id,
        name: 'Updated University',
        location: {
          id: otherLocation.id,
          city: 'Changed City',
          state: 'Changed State',
          country: 'Changed Country',
          timezone: 'Australia/Perth',
          addressLine1: '1 College Street',
          createdAt: '2000-01-01T00:00:00.000Z',
          updatedAt: '2000-01-01T00:00:00.000Z',
          deletedAt: null,
        },
        createdAt: '2000-01-01T00:00:00.000Z',
        updatedAt: '2000-01-01T00:00:00.000Z',
        deletedAt: '2000-01-01T00:00:00.000Z',
      }
      const original = structuredClone(request)
      const { service } = createSubject()

      await service.updateInstitution({ param, request })

      const persisted = await institutionRepository.findOneByOrFail({ id: institution.id })
      expect(persisted).toEqual({ ...institution, name: request.name, updatedAt: expect.any(Date) })
      expect(persisted.updatedAt.getTime()).toBeGreaterThan(institution.updatedAt.getTime())
      await expect(institutionRepository.findOneByOrFail({ id: other.id })).resolves.toEqual(other)
      await expect(locationRepository.findOneByOrFail({ id: location.id })).resolves.toEqual(location)
      await expect(locationRepository.findOneByOrFail({ id: otherLocation.id })).resolves.toEqual(otherLocation)
      expect(request).toEqual(original)
    })

    it('throws a 404 when no institution matches and leaves existing rows unchanged', async () => {
      const { institution } = await seed()
      const { service, warn } = createSubject()

      await expect(
        service.updateInstitution({
          param: { institutionId: '00000000-0000-4000-8000-000000000099' },
          request: { name: 'Missing University' },
        }),
      ).rejects.toMatchObject({ statusCode: 404, message: 'Institution not found' })

      await expect(institutionRepository.findOneByOrFail({ id: institution.id })).resolves.toEqual(institution)
      await expect(institutionRepository.count()).resolves.toBe(1)
      expect(warn).not.toHaveBeenCalled()
    })

    it.each([
      ['name', 'INSTITUTION_NAME_CONFLICT', 'An institution with this name already exists at this location'],
      ['domain', 'INSTITUTION_DOMAIN_CONFLICT', 'An institution with this domain already exists'],
    ] as const)(
      'maps a case-insensitive duplicate %s to a conflict and rolls back all changes',
      async (field, code, message) => {
        const { institution, location, param } = await seed()
        const otherLocation = field === 'domain' ? await createLocation('Melbourne') : location
        await institutionRepository.save(
          institutionRepository.create({
            name: 'Existing University',
            type: 'university',
            status: 'active',
            domain: 'existing.edu.au',
            locationId: otherLocation.id,
          }),
        )
        const { service, warn } = createSubject()

        await expect(
          service.updateInstitution({
            param,
            request: {
              [field]: field === 'name' ? 'EXISTING UNIVERSITY' : 'EXISTING.EDU.AU',
              website: 'https://must-not-persist.edu.au',
            },
          }),
        ).rejects.toMatchObject({ statusCode: 409, code, message, cause: expect.any(QueryFailedError) })

        await expect(institutionRepository.findOneByOrFail({ id: institution.id })).resolves.toEqual(institution)
        expect(warn).toHaveBeenCalledExactlyOnceWith({ code, message })
      },
    )

    it('allows retaining the same name and domain on the updated institution', async () => {
      const { institution, param } = await seed()
      const { service, warn } = createSubject()

      await service.updateInstitution({
        param,
        request: { name: institution.name, domain: 'original.edu.au', status: 'active' },
      })

      await expect(institutionRepository.findOneByOrFail({ id: institution.id })).resolves.toMatchObject({
        name: institution.name,
        domain: institution.domain,
        status: 'active',
      })
      expect(warn).not.toHaveBeenCalled()
    })

    it('allows reusing the name and domain of a soft-deleted institution', async () => {
      const { institution, location, param } = await seed()
      const deleted = await institutionRepository.save(
        institutionRepository.create({
          name: 'Deleted University',
          type: 'university',
          status: 'active',
          domain: 'deleted.edu.au',
          locationId: location.id,
        }),
      )
      await institutionRepository.softDelete(deleted.id)
      const { service, warn } = createSubject()

      await service.updateInstitution({ param, request: { name: deleted.name, domain: 'deleted.edu.au' } })

      await expect(institutionRepository.findOneByOrFail({ id: institution.id })).resolves.toMatchObject({
        name: deleted.name,
        domain: deleted.domain,
      })
      expect(warn).not.toHaveBeenCalled()
    })

    it('maps an invalid institution UUID to a bad request', async () => {
      const { service, warn } = createSubject()
      const code = 'INVALID_VALUE_FORMAT'
      const message = 'A supplied value has an invalid format'

      await expect(
        service.updateInstitution({
          param: { institutionId: 'not-a-uuid' },
          request: { name: 'Updated University' },
        }),
      ).rejects.toMatchObject({ statusCode: 400, code, message, cause: expect.any(QueryFailedError) })

      expect(warn).toHaveBeenCalledExactlyOnceWith({ code, message })
    })

    it('propagates an unmapped PostgreSQL length error without changing the institution', async () => {
      const { institution, param } = await seed()
      const { service, warn } = createSubject()

      const failure = await service
        .updateInstitution({ param, request: { name: 'a'.repeat(257) } })
        .catch((error: unknown) => error)

      expect(failure).toBeInstanceOf(QueryFailedError)
      expect(failure).toMatchObject({ driverError: { code: '22001' } })
      await expect(institutionRepository.findOneByOrFail({ id: institution.id })).resolves.toEqual(institution)
      expect(warn).not.toHaveBeenCalled()
    })

    it.each([{ id: '00000000-0000-4000-8000-000000000099', deletedAt: null }])(
      'only refreshes updatedAt when no editable fields remain: %j',
      async (request) => {
        const { institution, param } = await seed()
        const { service, warn } = createSubject()

        const result = await service.updateInstitution({ param, request })

        const persisted = await institutionRepository.findOneByOrFail({ id: institution.id })
        expect(persisted).toEqual({ ...institution, updatedAt: expect.any(Date) })
        expect(persisted.updatedAt.getTime()).toBeGreaterThan(institution.updatedAt.getTime())
        expect(result).toMatchObject({ id: institution.id, updatedAt: persisted.updatedAt.toISOString() })
        expect(warn).not.toHaveBeenCalled()
      },
    )
  })

  describe('FUNCTION - retrieveInstitution', () => {
    const persistInstitution = async (city = 'Sydney') => {
      const location = await createLocation(city)
      const institution = await institutionRepository.save(
        institutionRepository.create({
          name: `${city} University`,
          type: 'university',
          status: 'active',
          locationId: location.id,
        }),
      )
      return { institution, location }
    }

    it('retrieves the requested institution and its location with serialized timestamps', async () => {
      await persistInstitution('Melbourne')
      const { institution, location } = await persistInstitution()
      const { service } = createSubject()

      const result = await service.retrieveInstitution({ institutionId: institution.id })

      expect(result).toEqual({
        id: institution.id,
        name: 'Sydney University',
        type: 'university',
        status: 'active',
        facultyCount: 0,
        location: {
          id: location.id,
          addressLine1: null,
          addressLine2: null,
          city: 'Sydney',
          state: 'NSW',
          country: 'Australia',
          timezone: 'Australia/Sydney',
          createdAt: location.createdAt.toISOString(),
          updatedAt: location.updatedAt.toISOString(),
          deletedAt: null,
        },
        createdAt: institution.createdAt.toISOString(),
        updatedAt: institution.updatedAt.toISOString(),
        deletedAt: null,
      })
    })

    it('returns optional institution and address fields persisted in the database', async () => {
      const { institution, location } = await persistInstitution()
      const optionalFields = {
        website: 'https://crafty.edu.au',
        domain: 'crafty.edu.au',
        logoAssetId: 'logo-asset',
        brandImageAssetId: 'brand-image-asset',
        primaryBrandColor: '#123456',
        secondaryBrandColor: '#ABCDEF',
      }
      await institutionRepository.update(institution.id, optionalFields)
      await locationRepository.update(location.id, {
        addressLine1: '1 College Street',
        addressLine2: 'Building A',
      })

      const result = await createSubject().service.retrieveInstitution({ institutionId: institution.id })

      expect(result).toMatchObject({
        id: institution.id,
        ...optionalFields,
        location: {
          id: location.id,
          addressLine1: '1 College Street',
          addressLine2: 'Building A',
        },
      })
    })

    it('rejects with HTTP 404 when the institution does not exist', async () => {
      await persistInstitution()

      await expect(
        createSubject().service.retrieveInstitution({ institutionId: '00000000-0000-4000-8000-000000000001' }),
      ).rejects.toMatchObject({
        name: 'NotFoundError',
        statusCode: 404,
        message: 'no institution found',
      })
    })

    it('rejects with HTTP 404 for a soft-deleted institution', async () => {
      const { institution } = await persistInstitution()
      await institutionRepository.softDelete(institution.id)
      const deletedInstitution = await institutionRepository.findOneOrFail({
        where: { id: institution.id },
        withDeleted: true,
      })
      expect(deletedInstitution.deletedAt).toBeInstanceOf(Date)

      await expect(
        createSubject().service.retrieveInstitution({ institutionId: institution.id }),
      ).rejects.toMatchObject({
        name: 'NotFoundError',
        statusCode: 404,
        message: 'no institution found',
      })
    })

    it('propagates a database error for an invalid UUID', async () => {
      await expect(
        createSubject().service.retrieveInstitution({ institutionId: 'invalid-uuid' }),
      ).rejects.toMatchObject({
        name: 'QueryFailedError',
        driverError: { code: '22P02' },
      })
    })
  })

  describe('FUNCTION - listInstitution', () => {
    type Query = CoreTypes.institution.ListInstitutionQueryString

    const seed = async (names: string[]) => {
      const location = await createLocation()
      await locationRepository.update(location.id, { addressLine1: '1 College Street', addressLine2: 'Building A' })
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
    const list = (query: Query = {}) => createSubject().service.listInstitution(query)

    const seedFaculties = async (institutionIds: string[]) => {
      const user = await userRepository.save(
        userRepository.create({
          email: 'institution-faculty-admin@example.com',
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

    it('returns numeric faculty counts for each institution, including zero', async () => {
      const {
        institutions: [alpha, bravo, charlie],
      } = await seed(['Alpha', 'Bravo', 'Charlie'])
      await seedFaculties([alpha!.id, alpha!.id, charlie!.id])

      const result = await list()

      expect(result.data).toMatchObject([
        { id: alpha!.id, facultyCount: 2 },
        { id: bravo!.id, facultyCount: 0 },
        { id: charlie!.id, facultyCount: 1 },
      ])
      for (const institution of result.data) {
        expect(institution).not.toHaveProperty('faculties')
      }
      expect([...Value.Errors(CoreTypes.institution.ListInstitutionResponseSchema, result)]).toEqual([])
      expect(result.pagination).toEqual({ page: 1, pageSize: 20, total: 3, totalPages: 1 })
    })

    it('excludes soft-deleted faculties and returns zero when all faculties are deleted', async () => {
      const {
        institutions: [alpha, bravo],
      } = await seed(['Alpha', 'Bravo'])
      const [active, deleted, onlyDeleted] = await seedFaculties([alpha!.id, alpha!.id, bravo!.id])
      await facultyRepository.softDelete([deleted!.id, onlyDeleted!.id])

      const result = await list()

      expect(result.data).toMatchObject([
        { id: alpha!.id, facultyCount: 1 },
        { id: bravo!.id, facultyCount: 0 },
      ])
      await expect(facultyRepository.count()).resolves.toBe(1)
      await expect(facultyRepository.findOneByOrFail({ id: active!.id })).resolves.toBeDefined()
    })

    it('counts faculties on later pages without changing institution pagination totals', async () => {
      const {
        institutions: [alpha, bravo, charlie],
      } = await seed(['Alpha', 'Bravo', 'Charlie'])
      await seedFaculties([alpha!.id, bravo!.id, bravo!.id, bravo!.id, charlie!.id])

      const result = await list({ page: 2, pageSize: 1 })

      expect(result.data).toHaveLength(1)
      expect(result.data[0]).toMatchObject({ id: bravo!.id, facultyCount: 3 })
      expect(result.pagination).toEqual({ page: 2, pageSize: 1, total: 3, totalPages: 3 })
    })

    it.each([true, false])('returns schema-valid persisted data (optional fields: %s)', async (optional) => {
      const {
        institutions: [saved],
        location,
      } = await seed(['Crafty University'])
      const fields = {
        website: 'https://crafty.edu.au',
        domain: 'crafty.edu.au',
        logoAssetId: 'logo',
        brandImageAssetId: 'brand',
        primaryBrandColor: '#123456',
        secondaryBrandColor: '#ABCDEF',
      }
      if (optional) await institutionRepository.update(saved!.id, fields)
      const persisted = await institutionRepository.findOneByOrFail({ id: saved!.id })
      const { service, warn } = createSubject()

      const result = await service.listInstitution({})

      expect([...Value.Errors(CoreTypes.institution.ListInstitutionResponseSchema, result)]).toEqual([])
      expect(result.data).toHaveLength(1)
      expect(result.data[0]).toMatchObject({
        id: saved!.id,
        name: 'Crafty University',
        type: 'university',
        status: 'active',
        location: {
          id: location.id,
          city: 'Sydney',
          state: 'NSW',
          country: 'Australia',
          timezone: 'Australia/Sydney',
          addressLine1: '1 College Street',
          addressLine2: 'Building A',
        },
        createdAt: persisted.createdAt.toISOString(),
        updatedAt: persisted.updatedAt.toISOString(),
        deletedAt: null,
      })
      expect(result.data[0]).not.toHaveProperty('locationId')
      for (const [key, value] of Object.entries(fields)) {
        if (optional) expect(result.data[0]).toHaveProperty(key, value)
        else expect(result.data[0]).not.toHaveProperty(key)
      }
      expect(result.pagination).toEqual({ page: 1, pageSize: 20, total: 1, totalPages: 1 })
      expect(warn).not.toHaveBeenCalled()
    })

    it('defaults to twenty sorted results and counts records beyond the current page', async () => {
      const names = Array.from({ length: 21 }, (_, index) => `University ${String(index).padStart(2, '0')}`)
      await seed([...names].reverse())

      const result = await list()

      expect(result.data.map(({ name }) => name)).toEqual(names.slice(0, 20))
      expect(result.pagination).toEqual({ page: 1, pageSize: 20, total: 21, totalPages: 2 })
    })

    it.each<[Query, string[], number]>([
      [{ page: 2, pageSize: 2 }, ['Charlie', 'Delta'], 3],
      [{ page: 3, pageSize: 2 }, ['Echo'], 3],
      [{ page: 4, pageSize: 2 }, [], 3],
      [{ page: 1, pageSize: 5 }, ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'], 1],
      [{ pageSize: 2 }, ['Alpha', 'Bravo'], 3],
      [{ page: 2 }, [], 1],
    ])('paginates sorted results for %j', async (query, names, totalPages) => {
      await seed(['Echo', 'Charlie', 'Alpha', 'Delta', 'Bravo'])

      const result = await list(query)

      expect(result.data.map(({ name }) => name)).toEqual(names)
      expect(result.pagination).toEqual({ page: query.page ?? 1, pageSize: query.pageSize ?? 20, total: 5, totalPages })
    })

    it('orders equal names by ID for stable pagination across locations', async () => {
      const first = await createLocation('Sydney')
      const second = await createLocation('Melbourne')
      const ids = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'] as const
      await institutionRepository.save([
        institutionRepository.create({
          id: ids[1],
          name: 'University',
          type: 'university',
          status: 'active',
          locationId: first.id,
        }),
        institutionRepository.create({
          id: ids[0],
          name: 'University',
          type: 'university',
          status: 'active',
          locationId: second.id,
        }),
      ])

      const pageOne = await list({ page: 1, pageSize: 1 })
      const pageTwo = await list({ page: 2, pageSize: 1 })

      expect(pageOne.data.map(({ id }) => id)).toEqual([ids[0]])
      expect(pageTwo.data.map(({ id }) => id)).toEqual([ids[1]])
      expect(pageOne.pagination).toEqual({ page: 1, pageSize: 1, total: 2, totalPages: 2 })
      expect(pageTwo.pagination).toEqual({ page: 2, pageSize: 1, total: 2, totalPages: 2 })
    })

    it('returns an empty list and zero pages when there are no institutions', async () => {
      const result = await list()

      expect(result).toEqual({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } })
      expect([...Value.Errors(CoreTypes.institution.ListInstitutionResponseSchema, result)]).toEqual([])
    })

    it('excludes soft-deleted institutions from both results and totals', async () => {
      const {
        institutions: [deleted, active],
      } = await seed(['Arts University', 'Engineering University'])
      await institutionRepository.softDelete(deleted!.id)

      const result = await list()

      expect(result.data.map(({ id }) => id)).toEqual([active!.id])
      expect(result.pagination).toEqual({ page: 1, pageSize: 20, total: 1, totalPages: 1 })
      await expect(institutionRepository.count({ withDeleted: true })).resolves.toBe(2)
    })

    it.each([
      ['40001', 'TRANSACTION_CONFLICT'],
      ['40P01', 'DATABASE_DEADLOCK'],
    ])('maps PostgreSQL %s to a retryable error', async (driverCode, code) => {
      const failure = new QueryFailedError(
        'SELECT * FROM institution',
        [],
        Object.assign(new Error('Transaction failed'), { code: driverCode }),
      )
      // Inject transient failures without disrupting the shared test database.
      const queryBuilder = institutionRepository.createQueryBuilder('institution')
      vi.spyOn(queryBuilder, 'getRawAndEntities').mockRejectedValueOnce(failure)
      vi.spyOn(institutionRepository, 'createQueryBuilder').mockReturnValueOnce(queryBuilder)
      const { service, warn } = createSubject()
      const message = 'The operation could not be completed; please retry'

      await expect(service.listInstitution({})).rejects.toMatchObject({
        statusCode: 503,
        code,
        message,
        cause: failure,
      })
      expect(warn).toHaveBeenCalledExactlyOnceWith({ code, message })
    })

    it('maps a failure while fetching the pagination total', async () => {
      const failure = new QueryFailedError(
        'SELECT COUNT(*) FROM institution',
        [],
        Object.assign(new Error('Transaction failed'), { code: '40001' }),
      )
      const queryBuilder = institutionRepository.createQueryBuilder('institution')
      vi.spyOn(queryBuilder, 'getRawAndEntities').mockResolvedValueOnce({ entities: [], raw: [] })
      vi.spyOn(queryBuilder, 'getCount').mockRejectedValueOnce(failure)
      vi.spyOn(institutionRepository, 'createQueryBuilder').mockReturnValueOnce(queryBuilder)
      const { service, warn } = createSubject()

      await expect(service.listInstitution({})).rejects.toMatchObject({
        statusCode: 503,
        code: 'TRANSACTION_CONFLICT',
        cause: failure,
      })
      expect(queryBuilder.getCount).toHaveBeenCalledExactlyOnceWith()
      expect(warn).toHaveBeenCalledExactlyOnceWith({
        code: 'TRANSACTION_CONFLICT',
        message: 'The operation could not be completed; please retry',
      })
    })

    it.each([
      new Error('Institution query failed'),
      new QueryFailedError(
        'SELECT * FROM institution',
        [],
        Object.assign(new Error('Connection lost'), { code: '08006' }),
      ),
    ])('propagates unmapped failures unchanged: %s', async (failure) => {
      const queryBuilder = institutionRepository.createQueryBuilder('institution')
      vi.spyOn(queryBuilder, 'getRawAndEntities').mockRejectedValueOnce(failure)
      vi.spyOn(institutionRepository, 'createQueryBuilder').mockReturnValueOnce(queryBuilder)
      const { service, warn } = createSubject()

      await expect(service.listInstitution({})).rejects.toBe(failure)
      expect(warn).not.toHaveBeenCalled()
    })
  })
})
