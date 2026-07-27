import { userRepository } from '@/models/repositories'
import { describe, expect, it } from 'vitest'

const validBody = {
  confirmPassword: 'correct-horse-battery-staple',
  email: 'person%40example.com',
  firstName: 'Ada',
  lastName: 'Lovelace',
  password: 'correct-horse-battery-staple',
  role: 'student',
  status: 'unverified',
}

describe('registerUserController', () => {
  it.each(['student', 'teacher', 'parent', 'platform-admin'])(
    'registers a %s, saves the Auth0 user ID, sends a verification email, persists OTP fields, and returns the updated user',
    async (role) => {
      globalThis.authService.userExists.mockResolvedValue(false)
      globalThis.authService.registerUser.mockResolvedValue({
        email: 'person@example.com',
        user_id: 'auth0|123',
      } as never)
      globalThis.authService.sendVerificationEmail.mockResolvedValue({
        otpAttempts: 0,
        otpHash: 'hashed-otp',
        otpHashExpiration: '2026-01-01T00:10:00.000Z',
      })

      const response = await globalThis.app.inject({
        body: {
          ...validBody,
          role,
        },
        headers: {
          authorization: 'Bearer test-service-token',
        },
        method: 'POST',
        url: '/auth/register',
      })

      expect(response.statusCode).toBe(200)
      expect(response.json()).toMatchObject({
        email: 'person@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        role,
        status: 'unverified',
      })
      expect(globalThis.authService.userExists).toHaveBeenCalledWith('person@example.com')
      expect(globalThis.authService.registerUser).toHaveBeenCalledWith({
        email: 'person@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        password: 'correct-horse-battery-staple',
      })
      expect(globalThis.authService.sendVerificationEmail).toHaveBeenCalledWith({
        email: 'person@example.com',
        firstName: 'Ada',
      })

      const persistedUser = await userRepository.findOneOrFail({
        where: { email: 'person@example.com' },
      })

      expect(persistedUser).toMatchObject({
        auth0UserId: 'auth0|123',
        email: 'person@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        otpAttempts: 0,
        otpHash: 'hashed-otp',
        role,
        status: 'unverified',
      })
      expect(persistedUser.otpHashExpiration).toEqual(new Date('2026-01-01T00:10:00.000Z'))
      expect(persistedUser.otpLastSentAt).toBeInstanceOf(Date)
    },
  )

  it('rejects registration when the user exists in Auth0', async () => {
    globalThis.authService.userExists.mockResolvedValue(true)

    const response = await globalThis.app.inject({
      body: validBody,
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/register',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      message: 'A user with person%40example.com already exists',
    })
    await expect(userRepository.count()).resolves.toBe(0)
    expect(globalThis.authService.registerUser).not.toHaveBeenCalled()
  })

  it('rejects registration when the user exists in the database', async () => {
    await userRepository.save(
      userRepository.create({
        email: 'person@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        status: 'unverified',
      }),
    )
    globalThis.authService.userExists.mockResolvedValue(false)

    const response = await globalThis.app.inject({
      body: validBody,
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/register',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      message: 'A user with person%40example.com already exists',
    })
    await expect(userRepository.count({ where: { email: 'person@example.com' } })).resolves.toBe(1)
    expect(globalThis.authService.registerUser).not.toHaveBeenCalled()
  })

  it('returns a validation error when required body fields are missing', async () => {
    const response = await globalThis.app.inject({
      body: {
        email: 'person%40example.com',
      },
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/register',
    })

    expect(response.statusCode).toBe(400)
    await expect(userRepository.count()).resolves.toBe(0)
    expect(globalThis.authService.userExists).not.toHaveBeenCalled()
  })

  it('rejects requests without the service token', async () => {
    const response = await globalThis.app.inject({
      body: validBody,
      method: 'POST',
      url: '/auth/register',
    })

    expect(response.statusCode).toBe(401)
    await expect(userRepository.count()).resolves.toBe(0)
    expect(globalThis.authService.userExists).not.toHaveBeenCalled()
  })
})
