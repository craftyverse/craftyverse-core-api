import { CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import createHttpError from 'http-errors'
import { describe, expect, it, vi } from 'vitest'

const institutionId = '00000000-0000-4000-8000-000000000001'

const createFixture = async () => {
  globalThis.app.services.institution = () => globalThis.institutionService
  const retrieveInstitution = globalThis.institutionService.retrieveInstitution
  const logError = vi.spyOn(globalThis.app.log, 'error')

  const institution: CoreTypes.institution.RetrieveInstitutionReply = {
    ...Value.Create(CoreTypes.institution.RetrieveInstitutionReplySchema),
    id: institutionId,
    name: 'Crafty University',
    type: 'university',
    status: 'active',
  }
  const retrieve = (headers: Record<string, string> = { authorization: 'Bearer test-service-token' }) =>
    globalThis.app.inject({ method: 'GET', url: `/institution/${institutionId}`, headers })

  return { retrieveInstitution, institution, logError, retrieve }
}

describe('retrieveInstitutionController', () => {
  it.each([true, false])('returns the institution (optional fields present: %s)', async (includeOptionalFields) => {
    const { retrieveInstitution, institution, logError, retrieve } = await createFixture()
    if (includeOptionalFields) {
      Object.assign(institution, {
        website: 'https://crafty.edu.au',
        domain: 'crafty.edu.au',
        logoAssetId: 'logo-asset',
        brandImageAssetId: 'brand-image-asset',
        primaryBrandColor: '#123456',
        secondaryBrandColor: '#ABCDEF',
      })
    }
    retrieveInstitution.mockResolvedValue(institution)

    const response = await retrieve()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(institution)
    expect(Value.Check(CoreTypes.institution.RetrieveInstitutionReplySchema, response.json())).toBe(true)
    expect(retrieveInstitution).toHaveBeenCalledExactlyOnceWith({ institutionId })
    expect(logError).not.toHaveBeenCalled()
  })

  it.each([null, undefined])('returns 400 and logs when the service returns %s', async (result) => {
    const { retrieveInstitution, logError, retrieve } = await createFixture()
    retrieveInstitution.mockResolvedValue(result as never)

    const response = await retrieve()

    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({
      error: 'Bad Request',
      statusCode: 400,
      message: 'Failed to create location',
    })
    expect(retrieveInstitution).toHaveBeenCalledExactlyOnceWith({ institutionId })
    expect(logError).toHaveBeenCalledExactlyOnceWith({ message: 'Failed to create location' })
  })

  it.each([
    { error: createHttpError.NotFound('no institution found'), statusCode: 404, name: 'Not Found' },
    { error: new Error('Database unavailable'), statusCode: 500, name: 'Internal Server Error' },
  ])('returns $statusCode when the service rejects', async ({ error, statusCode, name }) => {
    const { retrieveInstitution, retrieve } = await createFixture()
    retrieveInstitution.mockRejectedValue(error)

    const response = await retrieve()

    expect(response.statusCode).toBe(statusCode)
    expect(response.json()).toEqual({ error: name, statusCode, message: error.message })
    expect(retrieveInstitution).toHaveBeenCalledExactlyOnceWith({ institutionId })
  })

  it('returns 500 when request services cannot be resolved', async () => {
    const { retrieveInstitution, retrieve } = await createFixture()
    globalThis.app.services.institution = () => {
      throw new Error('Services unavailable')
    }

    const response = await retrieve()

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({ message: 'Services unavailable' })
    expect(retrieveInstitution).not.toHaveBeenCalled()
  })

  it.each([{}, { authorization: 'Bearer invalid-token' }])('rejects unauthorized requests: %j', async (headers) => {
    const { retrieveInstitution, retrieve } = await createFixture()

    const response = await retrieve(headers)

    expect(response.statusCode).toBe(401)
    expect(response.json()).toMatchObject({ message: 'Missing or invalid service token' })
    expect(retrieveInstitution).not.toHaveBeenCalled()
  })
})
