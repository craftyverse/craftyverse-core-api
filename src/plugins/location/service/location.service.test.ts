import Fastify, { type FastifyBaseLogger } from 'fastify'
import type { DataSource, Repository } from 'typeorm'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { LocationEntity } from '@/models/location.model'

import type { LocationServiceType } from './location.service'

let AppDataSource: DataSource
let locationRepository: Repository<LocationEntity>
let createLocationService: (logger: FastifyBaseLogger) => LocationServiceType

const truncateLocations = async () => {
  await AppDataSource.query('TRUNCATE TABLE "location" RESTART IDENTITY CASCADE')
}

const createSubject = () => {
  const logger = Fastify({ logger: false }).log

  return {
    error: vi.spyOn(logger, 'error'),
    service: createLocationService(logger),
  }
}

describe('createLocationService', () => {
  beforeAll(async () => {
    ;({ AppDataSource } = await import('@/db/data-source'))
    ;({ locationRepository } = await import('@/models/repositories'))
    ;({ createLocationService } = await import('./location.service'))
    await truncateLocations()
  })

  afterEach(async () => {
    await truncateLocations()
  })

  afterAll(async () => {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy()
    }
  })

  describe('FUNCTION - createLocation', () => {
    it('creates and persists a location with both address lines', async () => {
      const { error, service } = createSubject()

      const result = await service.createLocation({
        addressLine1: '123 Craft Street',
        addressLine2: 'Suite 4',
        city: 'Sydney',
        state: 'NSW',
        country: 'Australia',
        timezone: 'Australia/Sydney',
      })

      expect(result).toMatchObject({
        id: expect.any(String),
        addressLine1: '123 Craft Street',
        addressLine2: 'Suite 4',
        city: 'Sydney',
        state: 'NSW',
        country: 'Australia',
        timezone: 'Australia/Sydney',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        deletedAt: null,
      })

      const persistedLocation = await locationRepository.findOneByOrFail({ id: result.id })

      expect(persistedLocation).toMatchObject({
        id: result.id,
        addressLine1: '123 Craft Street',
        addressLine2: 'Suite 4',
        city: 'Sydney',
        state: 'NSW',
        country: 'Australia',
        timezone: 'Australia/Sydney',
      })
      expect(result.createdAt).toBe(persistedLocation.createdAt.toISOString())
      expect(result.updatedAt).toBe(persistedLocation.updatedAt.toISOString())
      expect(error).not.toHaveBeenCalled()
    })

    it('persists omitted address lines as null', async () => {
      const { service } = createSubject()

      const result = await service.createLocation({
        city: 'Melbourne',
        state: 'VIC',
        country: 'Australia',
        timezone: 'Australia/Melbourne',
      })

      expect(result).not.toHaveProperty('addressLine1')
      expect(result).not.toHaveProperty('addressLine2')

      const persistedLocation = await locationRepository.findOneByOrFail({ id: result.id })

      expect(persistedLocation.addressLine1).toBeNull()
      expect(persistedLocation.addressLine2).toBeNull()
      expect(persistedLocation).toMatchObject({
        city: 'Melbourne',
        state: 'VIC',
        country: 'Australia',
        timezone: 'Australia/Melbourne',
      })
    })

    it('logs the attempted input and throws bad request when persistence returns no location', async () => {
      const { error, service } = createSubject()
      const save = vi.spyOn(locationRepository, 'save').mockResolvedValue(undefined as never)

      await expect(
        service.createLocation({
          addressLine1: '1 Failure Road',
          city: 'Brisbane',
          state: 'QLD',
          country: 'Australia',
          timezone: 'Australia/Brisbane',
        }),
      ).rejects.toMatchObject({
        message: 'saving the location was unsuccessful',
        statusCode: 400,
      })

      expect(save).toHaveBeenCalledOnce()
      expect(error).toHaveBeenCalledWith({
        message: 'saving the location was unsuccessful',
        input: {
          addressLine1: '1 Failure Road',
          city: 'Brisbane',
          state: 'QLD',
          country: 'Australia',
          timezone: 'Australia/Brisbane',
        },
      })
      await expect(locationRepository.count()).resolves.toBe(0)
    })
  })

  describe('FUNCTION - getLocation', () => {
    it('returns the location matching the supplied identifier', async () => {
      const { error, service } = createSubject()
      const createdLocation = await service.createLocation({
        addressLine1: '123 Craft Street',
        addressLine2: 'Suite 4',
        city: 'Sydney',
        state: 'NSW',
        country: 'Australia',
        timezone: 'Australia/Sydney',
      })

      const result = await service.getLocation(createdLocation.id)

      expect(result).toEqual(createdLocation)
      expect(error).not.toHaveBeenCalled()
    })

    it('logs and throws not found when the location does not exist', async () => {
      const { error, service } = createSubject()

      await expect(service.getLocation('00000000-0000-0000-0000-000000000000')).rejects.toMatchObject({
        message: 'no location found',
        statusCode: 404,
      })

      expect(error).toHaveBeenCalledWith({ message: 'no location found' })
    })
  })
})
