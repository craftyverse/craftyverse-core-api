import type { ManagementClient } from 'auth0'
import type { FastifyBaseLogger } from 'fastify'
import { describe, expect, it, vi } from 'vitest'

import type { EmailServiceType } from '@/plugins/email/service'
import { createAuthService } from './auth.service'

describe('createAuthService', () => {
  const createSubject = () => {
    const authClient = {
      users: {
        create: vi.fn(),
        listUsersByEmail: vi.fn(),
      },
    } as unknown as ManagementClient

    const logger = {
      error: vi.fn(),
      warn: vi.fn(),
    } as unknown as FastifyBaseLogger
    const emailService = {
      sendEmail: vi.fn(),
    } as unknown as EmailServiceType

    return {
      authClient,
      createUser: vi.mocked(authClient.users.create),
      emailService,
      error: vi.mocked(logger.error),
      listUsersByEmail: vi.mocked(authClient.users.listUsersByEmail),
      logger,
      sendEmail: vi.mocked(emailService.sendEmail),
      warn: vi.mocked(logger.warn),
      service: createAuthService(authClient, logger, emailService),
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

    it('logs and returns false when Auth0 returns no users', async () => {
      const { listUsersByEmail, service, warn } = createSubject()
      listUsersByEmail.mockResolvedValue([] as never)

      await expect(service.userExists('missing@example.com')).resolves.toBe(false)

      expect(warn).toHaveBeenCalledWith({
        email: 'missing@example.com',
        message: 'User does not exist in Auth0',
      })
    })

    it('logs and returns false when Auth0 returns no result', async () => {
      const { listUsersByEmail, service, warn } = createSubject()
      listUsersByEmail.mockResolvedValue(undefined as never)

      await expect(service.userExists('missing@example.com')).resolves.toBe(false)

      expect(warn).toHaveBeenCalledWith({
        email: 'missing@example.com',
        message: 'User does not exist in Auth0',
      })
    })
  })

  describe('FUNCTION - registerUser', () => {
    it('creates an Auth0 user and returns the created user', async () => {
      const { createUser, service, warn } = createSubject()
      const createdUser = { email: 'person@example.com', user_id: 'auth0|123' }
      createUser.mockResolvedValue(createdUser as never)

      await expect(
        service.registerUser({
          email: 'person@example.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
          password: 'correct-horse-battery-staple',
        }),
      ).resolves.toBe(createdUser)

      expect(createUser).toHaveBeenCalledWith({
        connection: 'Username-Password-Authentication',
        email: 'person@example.com',
        password: 'correct-horse-battery-staple',
      })
      expect(warn).not.toHaveBeenCalled()
    })

    it('logs and throws when Auth0 does not return a created user', async () => {
      const { createUser, error, service, warn } = createSubject()
      createUser.mockResolvedValue(undefined as never)

      await expect(
        service.registerUser({
          email: 'person@example.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
          password: 'correct-horse-battery-staple',
        }),
      ).rejects.toMatchObject({
        message: 'Failed to create user in Auth0',
        statusCode: 400,
      })

      expect(error).toHaveBeenCalledWith({
        message: 'Failed to create user in Auth0',
        user_email: 'person@example.com',
      })
      expect(warn).not.toHaveBeenCalled()
    })
  })

  describe('FUNCTION - sendVerificationEmail', () => {
    it('renders and sends a verification email and returns OTP persistence fields', async () => {
      const { sendEmail, service } = createSubject()
      sendEmail.mockResolvedValue({} as never)

      const result = await service.sendVerificationEmail({
        email: 'person@example.com',
        firstName: 'Ada',
      })

      expect(sendEmail).toHaveBeenCalledWith({
        html: expect.any(String),
        subject: expect.any(String),
        text: expect.any(String),
        to: 'person@example.com',
      })
      expect(result).toMatchObject({
        otpAttempts: 0,
        otpHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        otpHashExpiration: expect.any(String),
      })
      expect(new Date(result?.otpHashExpiration as string).toString()).not.toBe('Invalid Date')
    })

    it('logs and throws when verification email delivery fails', async () => {
      const { error, sendEmail, service } = createSubject()
      const smtpError = new Error('SMTP unavailable')
      sendEmail.mockRejectedValue(smtpError)

      await expect(
        service.sendVerificationEmail({
          email: 'person@example.com',
          firstName: 'Ada',
        }),
      ).rejects.toMatchObject({
        message: 'Failed to send verification email',
        statusCode: 500,
      })

      expect(error).toHaveBeenCalledWith(
        {
          error: smtpError,
          user_email: 'person@example.com',
        },
        'Failed to send verification email',
      )
    })
  })
})
