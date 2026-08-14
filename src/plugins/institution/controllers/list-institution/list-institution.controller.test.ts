import { institutionRepository, locationRepository } from '@/models/repositories'
import { describe, expect, it } from 'vitest'

const serviceTokenHeaders = {
  authorization: 'Bearer test-service-token',
}

type InstitutionSeed = {
  name: string
  createdAt: Date
  website?: string
  domain?: string
  logoAssetId?: string
  brandImageAssetId?: string
  primaryBrandColor?: string
  secondaryBrandColor?: string
}

const seedInstitution = async ({ name, createdAt, ...optionalFields }: InstitutionSeed) => {
  const location = await locationRepository.save(
    locationRepository.create({
      addressLine1: `${name} campus`,
      city: 'Sydney',
      state: 'NSW',
      country: 'Australia',
      timezone: 'Australia/Sydney',
    }),
  )

  return institutionRepository.save(
    institutionRepository.create({
      name,
      type: 'university',
      locationId: location.id,
      status: 'active',
      createdAt,
      updatedAt: createdAt,
      ...optionalFields,
    }),
  )
}

describe('listInstitutionController', () => {
  it('returns an empty first page using the default pagination values', async () => {
    const response = await globalThis.app.inject({
      headers: serviceTokenHeaders,
      method: 'GET',
      url: '/institution',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      data: [],
      pagination: {
        page: 1,
        pageSize: 20,
        total: 0,
        totalPages: 0,
      },
    })
  })

  it('returns the requested page in newest-first order with pagination metadata', async () => {
    await Promise.all([
      seedInstitution({ name: 'Oldest University', createdAt: new Date('2026-01-01T00:00:00.000Z') }),
      seedInstitution({ name: 'Older University', createdAt: new Date('2026-02-01T00:00:00.000Z') }),
      seedInstitution({ name: 'Newer University', createdAt: new Date('2026-03-01T00:00:00.000Z') }),
      seedInstitution({ name: 'Newest University', createdAt: new Date('2026-04-01T00:00:00.000Z') }),
      seedInstitution({ name: 'Latest University', createdAt: new Date('2026-05-01T00:00:00.000Z') }),
    ])

    const response = await globalThis.app.inject({
      headers: serviceTokenHeaders,
      method: 'GET',
      url: '/institution?page=2&pageSize=2',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      data: [{ name: 'Newer University' }, { name: 'Older University' }],
      pagination: {
        page: 2,
        pageSize: 2,
        total: 5,
        totalPages: 3,
      },
    })
    await expect(institutionRepository.count()).resolves.toBe(5)
  })

  it('serializes institution fields, the related location, and timestamps', async () => {
    const createdAt = new Date('2026-06-01T01:02:03.000Z')
    const institution = await seedInstitution({
      name: 'Crafty University',
      createdAt,
      website: 'https://crafty.example',
      domain: 'crafty.example',
      logoAssetId: 'logo-asset',
      brandImageAssetId: 'brand-image-asset',
      primaryBrandColor: '#123456',
      secondaryBrandColor: '#ABCDEF',
    })

    const response = await globalThis.app.inject({
      headers: serviceTokenHeaders,
      method: 'GET',
      url: '/institution?page=1&pageSize=1',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      data: [
        {
          id: institution.id,
          name: 'Crafty University',
          type: 'university',
          location: {
            id: institution.locationId,
            addressLine1: 'Crafty University campus',
            city: 'Sydney',
            state: 'NSW',
            country: 'Australia',
            timezone: 'Australia/Sydney',
            createdAt: expect.any(String),
            updatedAt: expect.any(String),
            deletedAt: null,
          },
          website: 'https://crafty.example',
          domain: 'crafty.example',
          logoAssetId: 'logo-asset',
          brandImageAssetId: 'brand-image-asset',
          primaryBrandColor: '#123456',
          secondaryBrandColor: '#ABCDEF',
          status: 'active',
          createdAt: createdAt.toISOString(),
          updatedAt: createdAt.toISOString(),
          deletedAt: null,
        },
      ],
      pagination: {
        page: 1,
        pageSize: 1,
        total: 1,
        totalPages: 1,
      },
    })
  })

  it('excludes soft-deleted institutions from the results and total', async () => {
    const visible = await seedInstitution({
      name: 'Visible University',
      createdAt: new Date('2026-02-01T00:00:00.000Z'),
    })
    const deleted = await seedInstitution({
      name: 'Deleted University',
      createdAt: new Date('2026-03-01T00:00:00.000Z'),
    })
    await institutionRepository.softDelete(deleted.id)

    const response = await globalThis.app.inject({
      headers: serviceTokenHeaders,
      method: 'GET',
      url: '/institution?page=1&pageSize=20',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      data: [{ id: visible.id, name: 'Visible University' }],
      pagination: {
        page: 1,
        pageSize: 20,
        total: 1,
        totalPages: 1,
      },
    })
  })

  it.each([
    ['/institution?page=0&pageSize=20', 'page below its minimum'],
    ['/institution?page=1&pageSize=0', 'page size below its minimum'],
    ['/institution?page=1&pageSize=101', 'page size above its maximum'],
    ['/institution?page=1.5&pageSize=20', 'fractional page'],
    ['/institution?page=invalid&pageSize=20', 'non-numeric page'],
  ])('rejects an invalid query for %s (%s)', async (url) => {
    const response = await globalThis.app.inject({
      headers: serviceTokenHeaders,
      method: 'GET',
      url,
    })

    expect(response.statusCode).toBe(400)
    await expect(institutionRepository.count()).resolves.toBe(0)
  })

  it('rejects requests without the service token', async () => {
    await seedInstitution({
      name: 'Protected University',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    })

    const response = await globalThis.app.inject({
      method: 'GET',
      url: '/institution',
    })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toMatchObject({
      error: 'Unauthorized',
      message: 'Missing or invalid service token',
      statusCode: 401,
    })
  })
})
