import { institutionRepository, locationRepository } from '@/models/repositories'
import { CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import type { FastifyReply } from 'fastify'
import { describe, expect, it, vi } from 'vitest'
import { updateInstitutionController } from './update-institution.controller'

const seed = async (name = 'Crafty University', domain = 'crafty.edu.au', locationId?: string) => {
  const location = await locationRepository.save(
    locationRepository.create({
      city: 'Sydney',
      state: 'NSW',
      country: 'Australia',
      timezone: 'Australia/Sydney',
      addressLine1: '1 Learning Lane',
    }),
  )
  const institution = await institutionRepository.save(
    institutionRepository.create({
      name,
      domain,
      type: 'university',
      status: 'draft',
      locationId: locationId ?? location.id,
    }),
  )

  return { institution, location }
}

const update = (
  institutionId: string,
  payload: object = { status: 'active' },
  headers: Record<string, string> = { authorization: 'Bearer test-service-token' },
) => globalThis.app.inject({ method: 'PATCH', url: `/institution/${institutionId}`, headers, payload })

describe('updateInstitutionController', () => {
  it('returns a schema-valid institution with its location after a partial update', async () => {
    const { institution, location } = await seed()
    const { institution: other } = await seed('Other University', 'other.edu.au')
    const response = await update(institution.id)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      id: institution.id,
      name: institution.name,
      status: 'active',
      location: { id: location.id, city: 'Sydney' },
      facultyCount: 0,
      createdAt: institution.createdAt.toISOString(),
      deletedAt: null,
    })
    expect(Value.Check(CoreTypes.institution.UpdateInstitutionReplySchema, response.json())).toBe(true)
    await expect(institutionRepository.findOneByOrFail({ id: institution.id })).resolves.toMatchObject({
      status: 'active',
      locationId: location.id,
    })
    await expect(institutionRepository.findOneByOrFail({ id: other.id })).resolves.toEqual(other)
  })

  it('serializes updated optional fields and timestamps', async () => {
    const { institution } = await seed()
    const fields = {
      name: 'Updated Institute',
      type: 'vocational',
      website: 'https://updated.edu.au',
      domain: 'updated.edu.au',
      logoAssetId: 'logo-asset',
      brandImageAssetId: 'brand-asset',
      primaryBrandColor: '#123456',
      secondaryBrandColor: '#ABCDEF',
    }

    const response = await update(institution.id, fields)
    const persisted = await institutionRepository.findOneByOrFail({ id: institution.id })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ ...fields, updatedAt: persisted.updatedAt.toISOString() })
    expect(Value.Check(CoreTypes.institution.UpdateInstitutionReplySchema, response.json())).toBe(true)
    expect(persisted).toMatchObject({ ...fields, status: 'draft', locationId: institution.locationId })
  })

  it.each([{}, { status: 'invalid' }, { type: 'invalid' }, { name: {} }, { location: {} }])(
    'rejects an invalid body before updating: %j',
    async (payload) => {
      const { institution } = await seed()
      const write = vi.spyOn(institutionRepository, 'update')

      const response = await update(institution.id, payload)

      expect(response.statusCode).toBe(400)
      expect(response.json()).toMatchObject({ error: 'Bad Request', statusCode: 400 })
      expect(write).not.toHaveBeenCalled()
      await expect(institutionRepository.findOneByOrFail({ id: institution.id })).resolves.toEqual(institution)
    },
  )

  it.each([{}, { authorization: 'Bearer invalid-token' }])('rejects unauthorized updates: %j', async (headers) => {
    const { institution } = await seed()
    const write = vi.spyOn(institutionRepository, 'update')

    const response = await update(institution.id, { status: 'active' }, headers)

    expect(response.statusCode).toBe(401)
    expect(response.json()).toMatchObject({ message: 'Missing or invalid service token' })
    expect(write).not.toHaveBeenCalled()
    await expect(institutionRepository.findOneByOrFail({ id: institution.id })).resolves.toEqual(institution)
  })

  it('returns 404 when the institution does not exist', async () => {
    const response = await update('00000000-0000-4000-8000-000000000001')

    expect(response.statusCode).toBe(404)
    expect(response.json()).toMatchObject({ error: 'Not Found', message: 'Institution not found' })
  })

  it('returns 400 for an invalid institution UUID', async () => {
    const response = await update('invalid-uuid')

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ message: 'A supplied value has an invalid format' })
  })

  it.each([
    ['name', 'An institution with this name already exists at this location'],
    ['domain', 'An institution with this domain already exists'],
  ] as const)('returns 409 for a duplicate %s without changing either institution', async (field, message) => {
    const { institution, location } = await seed()
    const { institution: other } = await seed(
      'Other University',
      'other.edu.au',
      field === 'name' ? location.id : undefined,
    )

    const response = await update(institution.id, { [field]: other[field]!.toUpperCase() })

    expect(response.statusCode).toBe(409)
    expect(response.json()).toMatchObject({ error: 'Conflict', message })
    await expect(institutionRepository.findOneByOrFail({ id: institution.id })).resolves.toEqual(institution)
    await expect(institutionRepository.findOneByOrFail({ id: other.id })).resolves.toEqual(other)
  })

  it('propagates an unexpected service failure as a 500 response', async () => {
    globalThis.app.services.institution = () => globalThis.institutionService
    globalThis.institutionService.updateInstitution.mockRejectedValueOnce(new Error('Update failed'))
    const institutionId = '00000000-0000-4000-8000-000000000001'

    const response = await update(institutionId)

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({ error: 'Internal Server Error', message: 'Update failed' })
    expect(globalThis.institutionService.updateInstitution).toHaveBeenCalledExactlyOnceWith({
      param: { institutionId },
      request: { status: 'active' },
    })
  })

  // The route requires an ID, so exercise the controller's defensive guard directly.
  it.each([undefined, ''])('logs and rejects a missing institution ID: %s', async (institutionId) => {
    globalThis.app.services.institution = () => globalThis.institutionService
    const error = vi.spyOn(globalThis.app.log, 'error')
    const request = {
      server: globalThis.app,
      log: globalThis.app.log,
      params: { institutionId },
      body: { status: 'active' },
    } as unknown as Parameters<typeof updateInstitutionController>[0]

    await expect(updateInstitutionController(request, {} as FastifyReply)).rejects.toMatchObject({
      statusCode: 400,
      message: 'No params provided',
    })
    expect(error).toHaveBeenCalledExactlyOnceWith({ message: 'No params provided' })
    expect(globalThis.institutionService.updateInstitution).not.toHaveBeenCalled()
  })
})
