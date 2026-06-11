import createError from 'http-errors'
import { describe, expect, it } from 'vitest'

describe('userExistsController', () => {
  it('responds with the normalized email and whether the user exists', async () => {
    globalThis.authService.userExists.mockResolvedValue(true)

    const response = await globalThis.app.inject({
      method: 'GET',
      url: '/auth/user-exists?email=%20person%2540example.com%20',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      email: 'person@example.com',
      userExists: true,
    })
    expect(globalThis.authService.userExists).toHaveBeenCalledWith('person@example.com')
  })

  it('returns unauthorized when Auth0 does not find the user', async () => {
    globalThis.authService.userExists.mockRejectedValue(createError.Unauthorized('User does not exist in Auth0'))

    const response = await globalThis.app.inject({
      method: 'GET',
      url: '/auth/user-exists?email=missing%40example.com',
    })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toMatchObject({
      error: 'Unauthorized',
      message: 'User does not exist in Auth0',
      statusCode: 401,
    })
  })

  it('returns a validation error when email is not provided', async () => {
    const response = await globalThis.app.inject({
      method: 'GET',
      url: '/auth/user-exists',
    })

    expect(response.statusCode).toBe(400)
    expect(globalThis.authService.userExists).not.toHaveBeenCalled()
  })
})
