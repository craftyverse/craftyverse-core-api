import { userRepository } from '@/models/repositories'
import createHttpError from 'http-errors'
import { describe, expect, it } from 'vitest'

const validBody = {
  email: 'person@example.com',
  password: 'correct-horse-battery-staple',
}

const createUser = () =>
  userRepository.save(
    userRepository.create({
      auth0UserId: 'auth0|123',
      email: validBody.email,
      firstName: 'Ada',
      lastName: 'Lovelace',
      role: 'student',
      status: 'verified',
    }),
  )

describe('loginController', () => {
  it('logs in a persisted user and returns the user with Auth0 tokens', async () => {
    const user = await createUser()
    globalThis.authService.login.mockResolvedValue({
      accessToken: 'access-token',
      idToken: 'id-token',
      refreshToken: 'refresh-token',
      tokenType: 'Bearer',
    })

    const response = await globalThis.app.inject({
      body: validBody,
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/login',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      accessToken: 'access-token',
      idToken: 'id-token',
      refreshToken: 'refresh-token',
      user: {
        auth0UserId: 'auth0|123',
        deletedAt: null,
        email: validBody.email,
        firstName: 'Ada',
        id: user.id,
        lastName: 'Lovelace',
        otpAttempts: 0,
        otpHash: null,
        otpHashExpiration: null,
        otpLastSentAt: null,
        role: 'student',
        status: 'verified',
      },
    })
    expect(response.json().user.createdAt).toEqual(expect.any(String))
    expect(response.json().user.updatedAt).toEqual(expect.any(String))
    expect(response.json()).not.toHaveProperty('tokenType')
    expect(globalThis.authService.login).toHaveBeenCalledWith(validBody)
  })

  it('returns not found without calling Auth0 when the user is not persisted', async () => {
    const response = await globalThis.app.inject({
      body: validBody,
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/login',
    })

    expect(response.statusCode).toBe(404)
    expect(response.json()).toMatchObject({
      error: 'Not Found',
      message: 'user not found',
      statusCode: 404,
    })
    expect(globalThis.authService.login).not.toHaveBeenCalled()
  })

  it('returns a clear error without calling Auth0 when the persisted user has an invalid role', async () => {
    await userRepository.save(
      userRepository.create({
        auth0UserId: 'auth0|123',
        email: validBody.email,
        firstName: 'Ada',
        lastName: 'Lovelace',
        role: 'legacy-admin',
        status: 'verified',
      }),
    )

    const response = await globalThis.app.inject({
      body: validBody,
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/login',
    })

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({
      error: 'Internal Server Error',
      message: 'User does not have a valid role',
      statusCode: 500,
    })
    expect(globalThis.authService.login).not.toHaveBeenCalled()
  })

  it('returns an authentication error from Auth0 without changing the persisted user', async () => {
    const user = await createUser()
    globalThis.authService.login.mockRejectedValue(createHttpError.Unauthorized('Invalid email and password'))

    const response = await globalThis.app.inject({
      body: {
        ...validBody,
        password: 'incorrect-password',
      },
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/login',
    })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toMatchObject({
      error: 'Unauthorized',
      message: 'Invalid email and password',
      statusCode: 401,
    })
    expect(globalThis.authService.login).toHaveBeenCalledWith({
      email: validBody.email,
      password: 'incorrect-password',
    })
    await expect(userRepository.findOneByOrFail({ id: user.id })).resolves.toMatchObject({
      email: validBody.email,
      status: 'verified',
    })
  })

  it('returns a validation error when required body fields are missing', async () => {
    await createUser()

    const response = await globalThis.app.inject({
      body: {
        email: validBody.email,
      },
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'POST',
      url: '/auth/login',
    })

    expect(response.statusCode).toBe(400)
    expect(globalThis.authService.login).not.toHaveBeenCalled()
  })

  it('rejects requests without the service token before calling Auth0', async () => {
    await createUser()

    const response = await globalThis.app.inject({
      body: validBody,
      method: 'POST',
      url: '/auth/login',
    })

    expect(response.statusCode).toBe(401)
    expect(globalThis.authService.login).not.toHaveBeenCalled()
  })
})
