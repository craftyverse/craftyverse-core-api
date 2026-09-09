import { AppDataSource } from '@/db/data-source'
import { institutionRepository, locationRepository } from '@/models/repositories'
import Fastify from 'fastify'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createInstitutionService } from './institution.service'

const truncateInstitutions = async () => {
  await AppDataSource.query('TRUNCATE TABLE "institution", "location" RESTART IDENTITY CASCADE')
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
})
