import { institutionRepository, locationRepository } from '@/models/repositories'
import type { CoreTypes } from '@craftyverse/types'
import { describe, expect, it } from 'vitest'

const serviceTokenHeaders = {
  authorization: 'Bearer test-service-token',
}

const validBody = {
  name: 'Crafty University',
  type: 'university',
  location: {
    addressLine1: '1 Learning Lane',
    addressLine2: 'Innovation Precinct',
    city: 'Sydney',
    state: 'NSW',
    country: 'Australia',
    timezone: 'Australia/Sydney',
  },
  website: 'https://www.crafty.edu.au',
  domain: 'crafty.edu.au',
  logoAssetId: 'logo-asset',
  brandImageAssetId: 'brand-image-asset',
  primaryBrandColor: '#123456',
  secondaryBrandColor: '#ABCDEF',
  status: 'active',
} as const

describe('createInstitutionController', () => {
  it('creates the location and a draft institution in the test database', async () => {
    const response = await globalThis.app.inject({
      body: validBody,
      headers: serviceTokenHeaders,
      method: 'POST',
      url: '/institution',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      id: expect.any(String),
      name: 'Crafty University',
      type: 'university',
      website: 'https://www.crafty.edu.au',
      domain: 'crafty.edu.au',
      logoAssetId: 'logo-asset',
      brandImageAssetId: 'brand-image-asset',
      primaryBrandColor: '#123456',
      secondaryBrandColor: '#ABCDEF',
      status: 'draft',
      location: {
        id: expect.any(String),
        addressLine1: '1 Learning Lane',
        addressLine2: 'Innovation Precinct',
        city: 'Sydney',
        state: 'NSW',
        country: 'Australia',
        timezone: 'Australia/Sydney',
      },
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
      deletedAt: null,
    })

    const persistedInstitution = await institutionRepository.findOneOrFail({
      where: { id: response.json().id },
      relations: { location: true },
    })

    expect(persistedInstitution).toMatchObject({
      name: 'Crafty University',
      type: 'university',
      status: 'draft',
      location: {
        city: 'Sydney',
        state: 'NSW',
        country: 'Australia',
        timezone: 'Australia/Sydney',
      },
    })
    await expect(locationRepository.count()).resolves.toBe(1)
    await expect(institutionRepository.count()).resolves.toBe(1)
  })

  it('creates an institution when optional fields are omitted', async () => {
    const response = await globalThis.app.inject({
      body: {
        name: 'Minimal College',
        type: 'vocational',
        location: {
          city: 'Melbourne',
          state: 'VIC',
          country: 'Australia',
          timezone: 'Australia/Melbourne',
        },
        status: 'approved',
      } satisfies CoreTypes.institution.CreateInstitutionRequest,
      headers: serviceTokenHeaders,
      method: 'POST',
      url: '/institution',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      name: 'Minimal College',
      type: 'vocational',
      status: 'draft',
      location: {
        city: 'Melbourne',
        state: 'VIC',
        country: 'Australia',
        timezone: 'Australia/Melbourne',
      },
    })
    expect(response.json()).not.toHaveProperty('website')
    expect(response.json()).not.toHaveProperty('domain')
  })

  it('returns the database conflict when an institution domain already exists', async () => {
    const firstResponse = await globalThis.app.inject({
      body: validBody,
      headers: serviceTokenHeaders,
      method: 'POST',
      url: '/institution',
    })

    expect(firstResponse.statusCode).toBe(200)

    const conflictResponse = await globalThis.app.inject({
      body: {
        ...validBody,
        name: 'Crafty Institute',
        domain: 'CRAFTY.EDU.AU',
        location: {
          ...validBody.location,
          city: 'Melbourne',
          state: 'VIC',
          timezone: 'Australia/Melbourne',
        },
      },
      headers: serviceTokenHeaders,
      method: 'POST',
      url: '/institution',
    })

    expect(conflictResponse.statusCode).toBe(409)
    expect(conflictResponse.json()).toMatchObject({
      error: 'Conflict',
      message: 'An institution with this domain already exists',
      statusCode: 409,
    })
    await expect(institutionRepository.count()).resolves.toBe(1)
    await expect(locationRepository.count()).resolves.toBe(2)
  })

  it('returns a validation error without writing to the database', async () => {
    const response = await globalThis.app.inject({
      body: {
        name: 'Invalid University',
        type: 'university',
        status: 'active',
      },
      headers: serviceTokenHeaders,
      method: 'POST',
      url: '/institution',
    })

    expect(response.statusCode).toBe(400)
    await expect(locationRepository.count()).resolves.toBe(0)
    await expect(institutionRepository.count()).resolves.toBe(0)
  })

  it('rejects requests without the service token before writing to the database', async () => {
    const response = await globalThis.app.inject({
      body: validBody,
      method: 'POST',
      url: '/institution',
    })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toMatchObject({
      error: 'Unauthorized',
      message: 'Missing or invalid service token',
      statusCode: 401,
    })
    await expect(locationRepository.count()).resolves.toBe(0)
    await expect(institutionRepository.count()).resolves.toBe(0)
  })

  it('returns bad request when the location service has no result', async () => {
    globalThis.app.services.location = () => globalThis.locationService
    globalThis.app.services.institution = () => globalThis.institutionService
    globalThis.locationService.createLocation.mockResolvedValue(undefined as never)

    const response = await globalThis.app.inject({
      body: validBody,
      headers: serviceTokenHeaders,
      method: 'POST',
      url: '/institution',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      error: 'Bad Request',
      message: 'Failed to create location',
      statusCode: 400,
    })
    expect(globalThis.institutionService.createInstitution).not.toHaveBeenCalled()
  })

  it('returns bad request when the institution service has no result', async () => {
    globalThis.app.services.institution = () => globalThis.institutionService
    globalThis.institutionService.createInstitution.mockResolvedValue(undefined as never)

    const response = await globalThis.app.inject({
      body: validBody,
      headers: serviceTokenHeaders,
      method: 'POST',
      url: '/institution',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      error: 'Bad Request',
      message: 'Failed to create institution',
      statusCode: 400,
    })
    await expect(locationRepository.count()).resolves.toBe(1)
    await expect(institutionRepository.count()).resolves.toBe(0)
  })
})
