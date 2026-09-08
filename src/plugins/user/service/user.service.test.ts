import Fastify, { type FastifyBaseLogger } from 'fastify'
import type { DataSource, Repository } from 'typeorm'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { UserEntity } from '@/models/users.model'

import type { UserServiceType } from './user.service'

let AppDataSource: DataSource
let userRepository: Repository<UserEntity>
let createUserService: (logger: FastifyBaseLogger) => UserServiceType

const truncateUsers = async () => {
  await AppDataSource.query('TRUNCATE TABLE "users" RESTART IDENTITY CASCADE')
}

const createSubject = () => {
  const logger = Fastify({ logger: false }).log

  return {
    error: vi.spyOn(logger, 'error'),
    logger,
    service: createUserService(logger),
    warn: vi.spyOn(logger, 'warn'),
  }
}

describe('createUserService', () => {
  beforeAll(async () => {
    ;({ AppDataSource } = await import('@/db/data-source'))
    const { CreateUserTable1781159177933 } = await import('@/db/migrations/1781159177933-create-user-table')
    const { AddAdditionalOptFieldsToUserTable1782371812584 } =
      await import('@/db/migrations/1782371812584-add-additional-opt-fields-to-user-table')
    const { UserEntity } = await import('@/models/users.model')

    AppDataSource.setOptions({
      entities: [UserEntity],
      migrations: [CreateUserTable1781159177933, AddAdditionalOptFieldsToUserTable1782371812584],
    })

    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize()
    }

    await AppDataSource.runMigrations()
    ;({ userRepository } = await import('@/models/repositories'))
    ;({ createUserService } = await import('./user.service'))
    await truncateUsers()
  })

  afterEach(async () => {
    await truncateUsers()
  })

  afterAll(async () => {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy()
    }
  })

  describe('FUNCTION - createUser', () => {
    it('creates and persists a user when the email does not exist', async () => {
      const { error, service, warn } = createSubject()

      const result = await service.createUser({
        email: 'person@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        status: 'unverified',
      })

      expect(result).toMatchObject({
        email: 'person@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        status: 'unverified',
      })
      expect('id' in result ? result.id : undefined).toEqual(expect.any(String))
      expect('createdAt' in result ? result.createdAt : undefined).toBeInstanceOf(Date)
      expect('updatedAt' in result ? result.updatedAt : undefined).toBeInstanceOf(Date)

      const persistedUser = await userRepository.findOne({
        where: { email: 'person@example.com' },
      })

      expect(persistedUser).toMatchObject({
        email: 'person@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        status: 'unverified',
      })
      expect(persistedUser?.id).toBe('id' in result ? result.id : undefined)
      expect(warn).toHaveBeenCalledWith({
        identifier: { email: 'person@example.com' },
        message: 'User not found',
      })
      expect(error).not.toHaveBeenCalled()
    })

    it('throws a bad request error and does not create a duplicate row', async () => {
      const { error, service, warn } = createSubject()
      await userRepository.save(
        userRepository.create({
          email: 'person@example.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
        }),
      )

      await expect(
        service.createUser({
          email: 'person@example.com',
          firstName: 'Grace',
          lastName: 'Hopper',
          status: 'verified',
        }),
      ).rejects.toMatchObject({
        message: 'User already exists',
        statusCode: 400,
      })

      await expect(userRepository.count({ where: { email: 'person@example.com' } })).resolves.toBe(1)
      await expect(userRepository.findOne({ where: { email: 'person@example.com' } })).resolves.toMatchObject({
        firstName: 'Ada',
        lastName: 'Lovelace',
      })
      expect(warn).toHaveBeenCalledWith({
        email: 'person@example.com',
        message: 'User already exists',
      })
      expect(error).not.toHaveBeenCalled()
    })

    it('logs and throws an internal server error when the repository save returns no user', async () => {
      const { error, service } = createSubject()
      const save = vi.spyOn(userRepository, 'save').mockResolvedValue(undefined as never)

      await expect(
        service.createUser({
          email: 'person@example.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
          status: 'unverified',
        }),
      ).rejects.toMatchObject({
        message: 'save user to db unsuccessful',
        statusCode: 500,
      })

      expect(save).toHaveBeenCalled()
      expect(error).toHaveBeenCalledWith({
        email: 'person@example.com',
        message: 'save user to db unsuccessful',
      })
    })
  })

  describe('FUNCTION - findOneBy', () => {
    it('returns a persisted user by email', async () => {
      const { service, warn } = createSubject()
      const user = await userRepository.save(
        userRepository.create({
          email: 'person@example.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
        }),
      )

      await expect(service.findOneBy({ email: 'person@example.com' })).resolves.toMatchObject({
        email: 'person@example.com',
        firstName: 'Ada',
        id: user.id,
        lastName: 'Lovelace',
      })
      expect(warn).not.toHaveBeenCalled()
    })

    it('returns a persisted user by Auth0 user ID', async () => {
      const { service, warn } = createSubject()
      const user = await userRepository.save(
        userRepository.create({
          auth0UserId: 'auth0|123',
          email: 'person@example.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
        }),
      )

      await expect(service.findOneBy({ auth0UserId: 'auth0|123' })).resolves.toMatchObject({
        auth0UserId: 'auth0|123',
        email: 'person@example.com',
        id: user.id,
      })
      expect(warn).not.toHaveBeenCalled()
    })

    it('logs the identifier and returns null when no user exists', async () => {
      const { service, warn } = createSubject()

      await expect(service.findOneBy({ email: 'missing@example.com' })).resolves.toBeNull()

      expect(warn).toHaveBeenCalledWith({
        identifier: { email: 'missing@example.com' },
        message: 'User not found',
      })
    })
  })

  describe('FUNCTION - updateByEmail', () => {
    it('updates the persisted user fields for the supplied email', async () => {
      const { service } = createSubject()
      const originalUser = await userRepository.save(
        userRepository.create({
          email: 'person@example.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
          status: 'unverified',
        }),
      )

      const result = await service.updateByEmail('person@example.com', {
        firstName: 'Grace',
        lastName: 'Hopper',
        otpAttempts: 2,
        otpHash: 'hashed-otp',
        otpHashExpiration: '2026-01-01T00:10:00.000Z',
        otpLastSentAt: '2026-01-01T00:00:00.000Z',
        status: 'verified',
      })

      expect(result).toMatchObject({
        email: 'person@example.com',
        firstName: 'Grace',
        id: originalUser.id,
        lastName: 'Hopper',
        otpAttempts: 2,
        otpHash: 'hashed-otp',
        status: 'verified',
      })
      expect(result.otpHashExpiration).toBe('2026-01-01T00:10:00.000Z')
      expect(result.otpLastSentAt).toBe('2026-01-01T00:00:00.000Z')

      const persistedUser = await userRepository.findOneOrFail({
        where: { email: 'person@example.com' },
      })

      expect(persistedUser).toMatchObject({
        email: 'person@example.com',
        firstName: 'Grace',
        id: originalUser.id,
        lastName: 'Hopper',
        otpAttempts: 2,
        otpHash: 'hashed-otp',
        status: 'verified',
      })
      expect(persistedUser.otpHashExpiration).toEqual(new Date('2026-01-01T00:10:00.000Z'))
      expect(persistedUser.otpLastSentAt).toEqual(new Date('2026-01-01T00:00:00.000Z'))
      await expect(userRepository.count({ where: { email: 'person@example.com' } })).resolves.toBe(1)
    })

    it('updates only the supplied fields and preserves the rest of the user', async () => {
      const { service } = createSubject()
      const originalUser = await userRepository.save(
        userRepository.create({
          email: 'person@example.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
          otpAttempts: 1,
          otpHash: 'old-hash',
          status: 'unverified',
        }),
      )

      const result = await service.updateByEmail('person@example.com', {
        otpAttempts: 2,
      })

      expect(result).toMatchObject({
        email: 'person@example.com',
        firstName: 'Ada',
        id: originalUser.id,
        lastName: 'Lovelace',
        otpAttempts: 2,
        otpHash: 'old-hash',
        status: 'unverified',
      })

      const persistedUser = await userRepository.findOneOrFail({
        where: { email: 'person@example.com' },
      })

      expect(persistedUser).toMatchObject({
        email: 'person@example.com',
        firstName: 'Ada',
        id: originalUser.id,
        lastName: 'Lovelace',
        otpAttempts: 2,
        otpHash: 'old-hash',
        status: 'unverified',
      })
    })

    it('logs and throws a not found error when no user exists for the email', async () => {
      const { error, service, warn } = createSubject()

      await expect(
        service.updateByEmail('missing@example.com', {
          status: 'verified',
        }),
      ).rejects.toMatchObject({
        message: 'User: missing@example.com was not found',
        statusCode: 404,
      })

      await expect(userRepository.count()).resolves.toBe(0)
      expect(warn).toHaveBeenCalledWith({
        identifier: { email: 'missing@example.com' },
        message: 'User not found',
      })
      expect(error).toHaveBeenCalledWith({
        email: 'missing@example.com',
        message: 'User: missing@example.com was not found',
      })
    })
  })
})
