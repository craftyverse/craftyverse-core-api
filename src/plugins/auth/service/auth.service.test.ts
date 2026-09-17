import { config } from '@/config/env'
import { AuthenticationClient, ManagementClient } from 'auth0'
import Fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'

import type { UserEntity } from '@/models/users.model'
import { hashOtp } from '@/plugins/auth/utils/otp'
import type { EmailServiceType } from '@/plugins/email/service'
import { createAuthService } from './auth.service'

describe('createAuthService', () => {
  const createSubject = () => {
    const authClient = new ManagementClient({
      domain: 'test.auth0.local',
      token: 'test-management-token',
    })
    const authenticationClient = new AuthenticationClient({
      domain: 'test.auth0.local',
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
    })
    const logger = Fastify({ logger: false }).log
    const sendEmail = vi.fn<EmailServiceType['sendEmail']>()
    const emailService = {
      sendEmail,
    } satisfies EmailServiceType

    return {
      createUser: vi.spyOn(authClient.users, 'create'),
      error: vi.spyOn(logger, 'error'),
      listUsersByEmail: vi.spyOn(authClient.users, 'listUsersByEmail'),
      passwordGrant: vi.spyOn(authenticationClient.oauth, 'passwordGrant'),
      sendEmail,
      service: createAuthService(authClient, authenticationClient, logger, emailService),
      updateUser: vi.spyOn(authClient.users, 'update').mockResolvedValue(undefined as never),
      warn: vi.spyOn(logger, 'warn'),
    }
  }

  describe('FUNCTION - login', () => {
    it('requests tokens using the password grant and returns the Auth0 token data', async () => {
      const { passwordGrant, service } = createSubject()
      passwordGrant.mockResolvedValue({
        data: {
          access_token: 'access-token',
          id_token: 'id-token',
          refresh_token: 'refresh-token',
          token_type: 'Bearer',
        },
        status: 200,
      } as never)

      await expect(
        service.login({
          email: 'person@example.com',
          password: 'correct-horse-battery-staple',
        }),
      ).resolves.toEqual({
        accessToken: 'access-token',
        idToken: 'id-token',
        refreshToken: 'refresh-token',
        tokenType: 'Bearer',
      })

      expect(passwordGrant).toHaveBeenCalledWith({
        audience: config.users.auth0.audience,
        password: 'correct-horse-battery-staple',
        scope: 'offline_access openid profile email',
        username: 'person@example.com',
      })
    })

    it('uses empty strings when Auth0 omits the optional ID and refresh tokens', async () => {
      const { passwordGrant, service } = createSubject()
      passwordGrant.mockResolvedValue({
        data: {
          access_token: 'access-token',
          token_type: 'Bearer',
        },
        status: 200,
      } as never)

      await expect(
        service.login({
          email: 'person@example.com',
          password: 'correct-horse-battery-staple',
        }),
      ).resolves.toEqual({
        accessToken: 'access-token',
        idToken: '',
        refreshToken: '',
        tokenType: 'Bearer',
      })
    })

    it('throws an internal server error when Auth0 returns no response', async () => {
      const { passwordGrant, service } = createSubject()
      passwordGrant.mockResolvedValue(undefined as never)

      await expect(
        service.login({
          email: 'person@example.com',
          password: 'correct-horse-battery-staple',
        }),
      ).rejects.toMatchObject({
        message: 'We cannot log you in',
        statusCode: 500,
      })
    })

    it.each([401, 403])('throws unauthorized when Auth0 responds with status %s', async (status) => {
      const { passwordGrant, service } = createSubject()
      passwordGrant.mockResolvedValue({ data: {}, status } as never)

      await expect(
        service.login({
          email: 'person@example.com',
          password: 'incorrect-password',
        }),
      ).rejects.toMatchObject({
        message: 'Invalid email and password',
        statusCode: 401,
      })
    })

    it('returns service unavailable when fetching Auth0 signing keys times out', async () => {
      const { passwordGrant, service, error } = createSubject()
      const timeout = Object.assign(new Error('request timed out'), { code: 'ERR_JWKS_TIMEOUT' })
      passwordGrant.mockRejectedValue(timeout)

      await expect(service.login({ email: 'person@example.com', password: 'secret' })).rejects.toMatchObject({
        statusCode: 503,
        message: 'Authentication is temporarily unavailable. Please try again.',
      })
      expect(error).toHaveBeenCalledWith(
        { err: timeout, auth0Domain: config.users.auth0.domain },
        'Auth0 signing-key request timed out',
      )
    })

    it('preserves errors rejected by the Auth0 SDK', async () => {
      const { passwordGrant, service } = createSubject()
      const authError = new Error("Grant type 'password' not allowed for the client.")
      passwordGrant.mockRejectedValue(authError)

      await expect(
        service.login({
          email: 'person@example.com',
          password: 'correct-horse-battery-staple',
        }),
      ).rejects.toBe(authError)
    })
  })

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

  describe('FUNCTION - verifyUser', () => {
    const createUser = (overrides: Partial<UserEntity> = {}): UserEntity =>
      ({
        email: 'person@example.com',
        firstName: 'Ada',
        auth0UserId: 'auth0|123',
        id: 'user-id',
        lastName: 'Lovelace',
        otpAttempts: 0,
        otpHash: hashOtp('123456'),
        otpHashExpiration: '2999-01-01T00:00:00.000Z',
        status: 'unverified',
        ...overrides,
      }) as UserEntity

    it('returns verified updates, clears OTP fields, and increments attempts when the submitted OTP matches', async () => {
      const { error, service, updateUser } = createSubject()

      await expect(
        service.verifyUser({
          otp: '123456',
          user: createUser({ otpAttempts: 2 }),
        }),
      ).resolves.toEqual({
        verified: true,
        updates: {
          status: 'verified',
          otpHash: null,
          otpHashExpiration: null,
          otpAttempts: 3,
        },
      })
      expect(updateUser).toHaveBeenCalledWith('auth0|123', {
        email_verified: true,
      })
      expect(error).not.toHaveBeenCalled()
    })

    it('returns failed verification updates and increments attempts when the submitted OTP does not match', async () => {
      const { error, service, updateUser } = createSubject()

      await expect(
        service.verifyUser({
          otp: '654321',
          user: createUser({ otpAttempts: 2 }),
        }),
      ).resolves.toEqual({
        verified: false,
        failedReason: 'provided otp does not match the recorded otp',
        updates: { otpAttempts: 3 },
      })
      expect(updateUser).not.toHaveBeenCalled()
      expect(error).not.toHaveBeenCalled()
    })

    it('allows the final OTP attempt before the limit is reached', async () => {
      const { error, service, updateUser } = createSubject()

      await expect(
        service.verifyUser({
          otp: '654321',
          user: createUser({ otpAttempts: 4 }),
        }),
      ).resolves.toEqual({
        verified: false,
        failedReason: 'provided otp does not match the recorded otp',
        updates: { otpAttempts: 5 },
      })
      expect(updateUser).not.toHaveBeenCalled()
      expect(error).not.toHaveBeenCalled()
    })

    it('throws a bad request error when a matching OTP user has no Auth0 user ID', async () => {
      const { error, service, updateUser } = createSubject()

      await expect(
        service.verifyUser({
          otp: '123456',
          user: createUser({ auth0UserId: null }),
        }),
      ).rejects.toMatchObject({
        message: 'Auth0 user ID is missing',
        statusCode: 400,
      })
      expect(updateUser).not.toHaveBeenCalled()
      expect(error).toHaveBeenCalledWith({ user_email: 'person@example.com' }, 'Auth0 user ID is missing')
    })

    it('throws a conflict error when the user is already verified', async () => {
      const { error, service } = createSubject()

      await expect(
        service.verifyUser({
          otp: '123456',
          user: createUser({ status: 'verified' }),
        }),
      ).rejects.toMatchObject({
        message: 'You are already verified',
        statusCode: 409,
      })
      expect(error).toHaveBeenCalledWith({ user_email: 'person@example.com' }, 'You are already verified')
    })

    it('throws a bad request error when the user has no stored OTP hash', async () => {
      const { error, service } = createSubject()

      await expect(
        service.verifyUser({
          otp: '123456',
          user: createUser({ otpHash: null }),
        }),
      ).rejects.toMatchObject({
        message: 'Your one time code is missing',
        statusCode: 400,
      })
      expect(error).toHaveBeenCalledWith({ user_email: 'person@example.com' }, 'Your one time code is missing')
    })

    it('throws a bad request error when the user has no stored OTP expiration', async () => {
      const { error, service } = createSubject()

      await expect(
        service.verifyUser({
          otp: '123456',
          user: createUser({ otpHashExpiration: null }),
        }),
      ).rejects.toMatchObject({
        message: 'Your one time code is missing',
        statusCode: 400,
      })
      expect(error).toHaveBeenCalledWith({ user_email: 'person@example.com' }, 'Your one time code is missing')
    })

    it('throws a gone error when the stored OTP has expired', async () => {
      const { error, service } = createSubject()

      await expect(
        service.verifyUser({
          otp: '123456',
          user: createUser({ otpHashExpiration: '2000-01-01T00:00:00.000Z' }),
        }),
      ).rejects.toMatchObject({
        message: 'your code has expired',
        statusCode: 410,
      })
      expect(error).toHaveBeenCalledWith({ user_email: 'person@example.com' }, 'your code has expired')
    })

    it('throws a too many requests error when the user has reached the OTP attempt limit', async () => {
      const { error, service } = createSubject()

      await expect(
        service.verifyUser({
          otp: '123456',
          user: createUser({ otpAttempts: 5 }),
        }),
      ).rejects.toMatchObject({
        message: 'You have exceeded the maximum number of attempts',
        statusCode: 429,
      })
      expect(error).toHaveBeenCalledWith(
        { user_email: 'person@example.com' },
        'You have exceeded the maximum number of attempts',
      )
    })
  })
})
