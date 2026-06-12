import { describe, expect, it } from 'vitest'

describe('userExistsController', () => {
  it('responds with the normalized email and whether the user exists', async () => {
    globalThis.authService.userExists.mockResolvedValue(true)

    const response = await globalThis.app.inject({
      headers: {
        authorization: 'Bearer test-service-token',
      },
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

  it('responds with userExists false when Auth0 does not find the user', async () => {
    globalThis.authService.userExists.mockResolvedValue(false)

    const response = await globalThis.app.inject({
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'GET',
      url: '/auth/user-exists?email=missing%40example.com',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      email: 'missing@example.com',
      userExists: false,
    })
    expect(globalThis.authService.userExists).toHaveBeenCalledWith('missing@example.com')
  })

  it('returns a validation error when email is not provided', async () => {
    const response = await globalThis.app.inject({
      headers: {
        authorization: 'Bearer test-service-token',
      },
      method: 'GET',
      url: '/auth/user-exists',
    })

    expect(response.statusCode).toBe(400)
    expect(globalThis.authService.userExists).not.toHaveBeenCalled()
  })

  it('rejects requests without the service token', async () => {
    globalThis.authService.userExists.mockResolvedValue(true)

    const response = await globalThis.app.inject({
      method: 'GET',
      url: '/auth/user-exists?email=person%40example.com',
    })

    expect(response.statusCode).toBe(401)
    expect(globalThis.authService.userExists).not.toHaveBeenCalled()
  })
})
