import { userRepository } from '@/models/repositories'
import type { UserEntity } from '@/models/users.model'
import { createAuthService } from '@/plugins/auth/service/auth.service'
import { hashOtp } from '@/plugins/auth/utils/otp'
import type { EmailServiceType } from '@/plugins/email/service'
import type { ManagementClient } from 'auth0'
import { describe, expect, it, vi } from 'vitest'

const createBody = (email: string, otp = '123456') => ({
  email,
  otp,
})

const createUser = async (email: string, overrides: Partial<UserEntity> = {}) =>
  userRepository.save(
    userRepository.create({
      auth0UserId: 'auth0|123',
      email,
      firstName: 'Ada',
      lastName: 'Lovelace',
      otpAttempts: 1,
      otpHash: hashOtp('123456'),
      otpHashExpiration: '2999-01-01T00:00:00.000Z',
      status: 'unverified',
      ...overrides,
    }),
  )

const useAuthService = () => {
  const updateUser = vi.fn(async () => undefined)
  const authClient = {
    users: {
      create: vi.fn(),
      listUsersByEmail: vi.fn(),
      update: updateUser,
    },
  } as unknown as ManagementClient
  const emailService = {
    sendEmail: vi.fn(),
  } as unknown as EmailServiceType

  globalThis.app.services.auth = (logger) => createAuthService(authClient, logger, emailService)

  return { updateUser }
}

describe('verifyUserController', () => {
  it('verifies an existing user, persists returned updates, and marks the Auth0 user as verified', async () => {
    const { updateUser } = useAuthService()
    const email = 'verify-success@example.com'
    const user = await createUser(email)

    const response = await globalThis.app.inject({
      body: createBody(email),
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/verify-user',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      auth0UserId: 'auth0|123',
      deletedAt: null,
      email,
      firstName: 'Ada',
      id: user.id,
      lastName: 'Lovelace',
      otpAttempts: 2,
      otpHash: null,
      otpHashExpiration: null,
      otpLastSentAt: null,
      status: 'verified',
    })
    expect(response.json().createdAt).toEqual(expect.any(String))
    expect(response.json().updatedAt).toEqual(expect.any(String))
    expect(updateUser).toHaveBeenCalledWith('auth0|123', {
      email_verified: true,
    })

    const persistedUser = await userRepository.findOneOrFail({
      where: { email },
    })

    expect(persistedUser).toMatchObject({
      email,
      firstName: 'Ada',
      id: user.id,
      lastName: 'Lovelace',
      otpAttempts: 2,
      otpHash: null,
      status: 'verified',
    })
    expect(persistedUser.otpHashExpiration).toBeNull()
  })

  it('persists an incremented attempt count when the submitted OTP does not match', async () => {
    const { updateUser } = useAuthService()
    const email = 'verify-wrong-otp@example.com'
    const user = await createUser(email)

    const response = await globalThis.app.inject({
      body: createBody(email, '654321'),
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/verify-user',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      auth0UserId: 'auth0|123',
      deletedAt: null,
      email,
      firstName: 'Ada',
      id: user.id,
      lastName: 'Lovelace',
      otpAttempts: 2,
      otpHash: hashOtp('123456'),
      otpHashExpiration: '2999-01-01T00:00:00.000Z',
      otpLastSentAt: null,
      status: 'unverified',
    })
    expect(response.json().createdAt).toEqual(expect.any(String))
    expect(response.json().updatedAt).toEqual(expect.any(String))
    expect(updateUser).not.toHaveBeenCalled()

    const persistedUser = await userRepository.findOneOrFail({
      where: { email },
    })

    expect(persistedUser).toMatchObject({
      email,
      id: user.id,
      otpAttempts: 2,
      otpHash: hashOtp('123456'),
      status: 'unverified',
    })
    expect(persistedUser.otpHashExpiration).toEqual(new Date('2999-01-01T00:00:00.000Z'))
  })

  it('returns not found when the user does not exist', async () => {
    const { updateUser } = useAuthService()

    const response = await globalThis.app.inject({
      body: createBody('verify-missing@example.com'),
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/verify-user',
    })

    expect(response.statusCode).toBe(404)
    expect(response.json()).toMatchObject({
      message: 'user does not exist',
    })
    expect(updateUser).not.toHaveBeenCalled()
    await expect(userRepository.count()).resolves.toBe(0)
  })

  it('returns conflict and preserves the user when the user is already verified', async () => {
    const { updateUser } = useAuthService()
    const email = 'verify-already-verified@example.com'
    const user = await createUser(email, { status: 'verified' })

    const response = await globalThis.app.inject({
      body: createBody(email),
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/verify-user',
    })

    expect(response.statusCode).toBe(409)
    expect(response.json()).toMatchObject({
      message: 'You are already verified',
    })
    expect(updateUser).not.toHaveBeenCalled()

    const persistedUser = await userRepository.findOneOrFail({
      where: { email },
    })

    expect(persistedUser).toMatchObject({
      id: user.id,
      otpAttempts: 1,
      status: 'verified',
    })
  })

  it('returns bad request and preserves the user when the stored OTP is missing', async () => {
    const { updateUser } = useAuthService()
    const email = 'verify-missing-otp@example.com'
    const user = await createUser(email, { otpHash: null })

    const response = await globalThis.app.inject({
      body: createBody(email),
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/verify-user',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      message: 'Your one time code is missing',
    })
    expect(updateUser).not.toHaveBeenCalled()

    const persistedUser = await userRepository.findOneOrFail({
      where: { email },
    })

    expect(persistedUser).toMatchObject({
      id: user.id,
      otpAttempts: 1,
      otpHash: null,
      status: 'unverified',
    })
  })

  it('returns gone and preserves the user when the stored OTP has expired', async () => {
    const { updateUser } = useAuthService()
    const email = 'verify-expired-otp@example.com'
    const user = await createUser(email, {
      otpHashExpiration: '2000-01-01T00:00:00.000Z',
    })

    const response = await globalThis.app.inject({
      body: createBody(email),
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/verify-user',
    })

    expect(response.statusCode).toBe(410)
    expect(response.json()).toMatchObject({
      message: 'your code has expired',
    })
    expect(updateUser).not.toHaveBeenCalled()

    const persistedUser = await userRepository.findOneOrFail({
      where: { email },
    })

    expect(persistedUser).toMatchObject({
      id: user.id,
      otpAttempts: 1,
      status: 'unverified',
    })
    expect(persistedUser.otpHashExpiration).toEqual(new Date('2000-01-01T00:00:00.000Z'))
  })

  it('returns too many requests and preserves the user when the OTP attempt limit is reached', async () => {
    const { updateUser } = useAuthService()
    const email = 'verify-too-many-attempts@example.com'
    const user = await createUser(email, { otpAttempts: 5 })

    const response = await globalThis.app.inject({
      body: createBody(email),
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/verify-user',
    })

    expect(response.statusCode).toBe(429)
    expect(response.json()).toMatchObject({
      message: 'You have exceeded the maximum number of attempts',
    })
    expect(updateUser).not.toHaveBeenCalled()

    const persistedUser = await userRepository.findOneOrFail({
      where: { email },
    })

    expect(persistedUser).toMatchObject({
      id: user.id,
      otpAttempts: 5,
      status: 'unverified',
    })
  })

  it('returns a validation error before changing a matching persisted user when required body fields are missing', async () => {
    const { updateUser } = useAuthService()
    const email = 'verify-invalid@example.com'
    const user = await createUser(email)

    const response = await globalThis.app.inject({
      body: {
        email,
      },
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/verify-user',
    })

    expect(response.statusCode).toBe(400)
    expect(updateUser).not.toHaveBeenCalled()

    const persistedUser = await userRepository.findOneOrFail({
      where: { email },
    })

    expect(persistedUser).toMatchObject({
      id: user.id,
      otpAttempts: 1,
      status: 'unverified',
    })
  })

  it('rejects requests without the service token before changing a matching persisted user', async () => {
    const { updateUser } = useAuthService()
    const email = 'verify-unauthorized@example.com'
    const user = await createUser(email)

    const response = await globalThis.app.inject({
      body: createBody(email),
      method: 'POST',
      url: '/auth/verify-user',
    })

    expect(response.statusCode).toBe(401)
    expect(updateUser).not.toHaveBeenCalled()

    const persistedUser = await userRepository.findOneOrFail({
      where: { email },
    })

    expect(persistedUser).toMatchObject({
      id: user.id,
      otpAttempts: 1,
      status: 'unverified',
    })
  })
})
