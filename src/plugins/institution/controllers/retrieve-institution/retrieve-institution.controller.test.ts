import { institutionRepository, locationRepository } from '@/models/repositories'
import { CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import { describe, expect, it } from 'vitest'

const createInstitution = async (includeOptionalFields = false, name = 'Crafty University') => {
  const location = await locationRepository.save(
    locationRepository.create({
      city: 'Sydney',
      state: 'NSW',
      country: 'Australia',
      timezone: 'Australia/Sydney',
      addressLine1: '1 Learning Lane',
      ...(includeOptionalFields && { addressLine2: 'Building A' }),
    }),
  )
  const optionalFields = includeOptionalFields
    ? {
        website: 'https://crafty.edu.au',
        domain: 'crafty.edu.au',
        logoAssetId: 'logo-asset',
        brandImageAssetId: 'brand-image-asset',
        primaryBrandColor: '#123456',
        secondaryBrandColor: '#ABCDEF',
      }
    : {}
  const institution = await institutionRepository.save(
    institutionRepository.create({
      name,
      type: 'university',
      status: 'active',
      locationId: location.id,
      ...optionalFields,
    }),
  )
  return { institution, location, optionalFields }
}

const retrieve = (
  institutionId: string,
  headers: Record<string, string> = { authorization: 'Bearer test-service-token' },
) => globalThis.app.inject({ method: 'GET', url: `/institution/${institutionId}`, headers })

describe('retrieveInstitutionController', () => {
  it.each([true, false])(
    'retrieves a persisted institution (optional fields present: %s)',
    async (includeOptionalFields) => {
      await createInstitution(false, 'Another University')
      const { institution, location, optionalFields } = await createInstitution(includeOptionalFields)

      const response = await retrieve(institution.id)

      expect(response.statusCode).toBe(200)
      expect(response.json()).toEqual({
        id: institution.id,
        name: 'Crafty University',
        type: 'university',
        status: 'active',
        facultyCount: 0,
        ...optionalFields,
        ...(includeOptionalFields && { logoAssetId: expect.stringContaining('X-Amz-Signature') }),
        location: {
          id: location.id,
          city: 'Sydney',
          state: 'NSW',
          country: 'Australia',
          timezone: 'Australia/Sydney',
          addressLine1: '1 Learning Lane',
          addressLine2: includeOptionalFields ? 'Building A' : '',
          createdAt: location.createdAt.toISOString(),
          updatedAt: location.updatedAt.toISOString(),
          deletedAt: null,
        },
        createdAt: institution.createdAt.toISOString(),
        updatedAt: institution.updatedAt.toISOString(),
        deletedAt: null,
      })
      expect(Value.Check(CoreTypes.institution.RetrieveInstitutionReplySchema, response.json())).toBe(true)
      if (includeOptionalFields) {
        expect(new URL(response.json().logoAssetId).pathname).toBe('/test-assets/logo-asset')
        expect((await institutionRepository.findOneByOrFail({ id: institution.id })).logoAssetId).toBe('logo-asset')
      }
    },
  )

  it.each([
    'http://localhost:4566/custom-assets/documents/user%40example.com/logos/logo.png',
    'https://custom-assets.s3.ap-southeast-2.amazonaws.com/documents/user%40example.com/logos/logo.png',
  ])('presigns a stored logo location: %s', async (logoAssetId) => {
    const { institution } = await createInstitution()
    await institutionRepository.update(institution.id, { logoAssetId })

    const response = await retrieve(institution.id)

    expect(response.statusCode).toBe(200)
    const logoUrl = new URL(response.json().logoAssetId)
    expect(logoUrl.searchParams.has('X-Amz-Signature')).toBe(true)
    expect(decodeURIComponent(logoUrl.pathname)).toBe('/custom-assets/documents/user@example.com/logos/logo.png')
    expect((await institutionRepository.findOneByOrFail({ id: institution.id })).logoAssetId).toBe(logoAssetId)
  })

  it('returns 404 when the requested institution does not exist', async () => {
    await createInstitution()

    const response = await retrieve('00000000-0000-4000-8000-000000000001')

    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual({
      error: 'Not Found',
      statusCode: 404,
      message: 'no institution found',
    })
  })

  it('returns 404 for a soft-deleted institution', async () => {
    const { institution } = await createInstitution()
    await institutionRepository.softDelete(institution.id)
    const deletedInstitution = await institutionRepository.findOneOrFail({
      where: { id: institution.id },
      withDeleted: true,
    })
    expect(deletedInstitution.deletedAt).toBeInstanceOf(Date)

    const response = await retrieve(institution.id)

    expect(response.statusCode).toBe(404)
    expect(response.json()).toMatchObject({ message: 'no institution found' })
  })

  it('returns 500 when PostgreSQL rejects an invalid institution UUID', async () => {
    const response = await retrieve('invalid-uuid')

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({
      error: 'Internal Server Error',
      message: 'invalid input syntax for type uuid: "invalid-uuid"',
    })
  })

  it.each([{}, { authorization: 'Bearer invalid-token' }])('rejects unauthorized requests: %j', async (headers) => {
    const { institution } = await createInstitution()

    const response = await retrieve(institution.id, headers)

    expect(response.statusCode).toBe(401)
    expect(response.json()).toEqual({
      error: 'Unauthorized',
      statusCode: 401,
      message: 'Missing or invalid service token',
    })
  })
})
