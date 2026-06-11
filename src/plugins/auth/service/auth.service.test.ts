import type { ManagementClient } from 'auth0'
import type { FastifyBaseLogger } from 'fastify'
import { describe, expect, it, vi } from 'vitest'

import { createAuthService } from './auth.service'

describe('createAuthService', () => {
  const createSubject = () => {
    const authClient = {
      users: {
        listUsersByEmail: vi.fn(),
      },
    } as unknown as ManagementClient

    const logger = {
      warn: vi.fn(),
    } as unknown as FastifyBaseLogger

    return {
      authClient,
      listUsersByEmail: vi.mocked(authClient.users.listUsersByEmail),
      logger,
      warn: vi.mocked(logger.warn),
      service: createAuthService(authClient, logger),
    }
  }

  describe('FUNCTION - userExists', () => {
    it('returns true when Auth0 finds a user by email', async () => {
      const { listUsersByEmail, service, warn } = createSubject()
      listUsersByEmail.mockResolvedValue([{ email: 'person@example.com' }] as never)

      await expect(service.userExists('person@example.com')).resolves.toBe(true)

      expect(listUsersByEmail).toHaveBeenCalledWith({ email: 'person@example.com' })
      expect(warn).not.toHaveBeenCalled()
    })

    it('logs and throws unauthorized when Auth0 returns no users', async () => {
      const { listUsersByEmail, service, warn } = createSubject()
      listUsersByEmail.mockResolvedValue([] as never)

      await expect(service.userExists('missing@example.com')).rejects.toMatchObject({
        message: 'User does not exist in Auth0',
        status: 401,
      })

      expect(warn).toHaveBeenCalledWith({
        email: 'missing@example.com',
        message: 'User does not exist in Auth0',
      })
    })

    it('logs and throws unauthorized when Auth0 returns no result', async () => {
      const { listUsersByEmail, service, warn } = createSubject()
      listUsersByEmail.mockResolvedValue(undefined as never)

      await expect(service.userExists('missing@example.com')).rejects.toMatchObject({
        message: 'User does not exist in Auth0',
        status: 401,
      })

      expect(warn).toHaveBeenCalledWith({
        email: 'missing@example.com',
        message: 'User does not exist in Auth0',
      })
    })
  })
})
