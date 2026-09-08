import { userRepository } from '@/models/repositories'
import { describe, expect, it } from 'vitest'

const createUser = (overrides: { auth0UserId?: string; email?: string } = {}) =>
  userRepository.save(
    userRepository.create({
      auth0UserId: 'auth0|123',
      email: 'person@example.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      role: 'student',
      status: 'verified',
      ...overrides,
    }),
  )

const injectLookup = (query = '', authenticated = true) =>
  globalThis.app.inject({
    headers: authenticated
      ? {
          authorization: 'Bearer test-service-token',
        }
      : {},
    method: 'GET',
    url: `/user/lookup${query}`,
  })

describe('retrieveUserController', () => {
  it('retrieves a persisted user by email', async () => {
    const user = await createUser()

    const response = await injectLookup('?email=person%40example.com')

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      auth0UserId: 'auth0|123',
      email: 'person@example.com',
      firstName: 'Ada',
      id: user.id,
      lastName: 'Lovelace',
      role: 'student',
      status: 'verified',
    })
  })

  it('retrieves a persisted user by Auth0 user ID', async () => {
    const user = await createUser({
      auth0UserId: 'auth0|456',
      email: 'another@example.com',
    })

    const response = await injectLookup('?auth0UserId=auth0%7C456')

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      auth0UserId: 'auth0|456',
      email: 'another@example.com',
      id: user.id,
    })
  })

  it('returns a bad request when neither identifier is provided', async () => {
    const response = await injectLookup()

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      message: 'email or auth0UserId is required',
    })
  })

  it('rejects requests without the service token', async () => {
    await createUser()

    const response = await injectLookup('?email=person%40example.com', false)

    expect(response.statusCode).toBe(401)
    expect(response.json()).toMatchObject({
      message: 'Missing or invalid service token',
    })
  })
})
