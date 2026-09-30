import accessTokenRouteLogging from '@/plugins/auth/hooks/auth.hook'
import {
  UpdateFacultyRouteOptions,
  UpdateFacultySchema,
} from '@/plugins/faculty/controllers/update-faculty/update-faculty.controller'
import facultyPlugin from '@/plugins/faculty/faculty.routes'
import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import Fastify from 'fastify'
import createHttpError from 'http-errors'
import { describe, expect, it, onTestFinished, vi } from 'vitest'

vi.mock('@/services', () => ({ getRequestServices: vi.fn() }))

const createFixture = async () => {
  const app = Fastify({ logger: false })
  onTestFinished(() => app.close())
  const updateFaculty = vi.fn<(request: CoreTypes.faculty.UpdateFacultyRequest) => Promise<unknown>>()
  const logError = vi.fn()
  vi.mocked(getRequestServices).mockReset()
  vi.mocked(getRequestServices).mockReturnValue({ faculty: { updateFaculty } } as unknown as ReturnType<
    typeof getRequestServices
  >)
  app.addHook('onRequest', async (request) => {
    request.log.error = logError
  })
  await app.register(accessTokenRouteLogging, { serviceToken: 'test-service-token' })
  await app.register(facultyPlugin)
  await app.ready()

  const body: CoreTypes.faculty.UpdateFacultyRequest = {
    facultyId: '00000000-0000-4000-8000-000000000001',
    fields: {
      name: 'Arts',
      iconKey: 'palette',
      colorKey: '#883AE1',
    },
  }
  const faculty: CoreTypes.faculty.UpdateFacultyReply = {
    ...Value.Create(CoreTypes.faculty.UpdateFacultyReplySchema),
    id: body.facultyId,
    name: body.fields.name!,
    iconKey: body.fields.iconKey,
    colorKey: body.fields.colorKey,
  }
  const update = (payload: object = body, headers = { authorization: 'Bearer test-service-token' }) =>
    app.inject({ method: 'PATCH', url: '/faculty', payload, headers })

  return { updateFaculty, logError, body, faculty, update }
}

describe('PATCH /faculty', () => {
  it('declares the update schemas and requires an access token', () => {
    expect(UpdateFacultyRouteOptions.config.requiresAccessToken).toBe(true)
    expect(UpdateFacultyRouteOptions.schema).toBe(UpdateFacultySchema)
    expect(UpdateFacultySchema.body).toBe(CoreTypes.faculty.UpdateFacultyRequestSchema)
    expect(UpdateFacultySchema.response).toEqual({ 200: CoreTypes.faculty.UpdateFacultyReplySchema })
  })

  it('updates a faculty and returns the shared-schema response', async () => {
    const { updateFaculty, logError, body, faculty, update } = await createFixture()
    updateFaculty.mockResolvedValue(faculty)

    const response = await update()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(faculty)
    expect(Value.Check(CoreTypes.faculty.UpdateFacultyReplySchema, response.json())).toBe(true)
    expect(getRequestServices).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ body }))
    expect(updateFaculty).toHaveBeenCalledExactlyOnceWith(body)
    expect(logError).not.toHaveBeenCalled()
  })

  it('rejects an empty faculty ID and logs the error', async () => {
    const { updateFaculty, logError, body, update } = await createFixture()

    const response = await update({ ...body, facultyId: '' })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({
      error: 'Bad Request',
      statusCode: 400,
      message: 'No faculty Id provided',
    })
    expect(logError).toHaveBeenCalledExactlyOnceWith({ message: 'No faculty Id provided' })
    expect(updateFaculty).not.toHaveBeenCalled()
  })

  it.each([
    ['missing fields', ({ facultyId }: CoreTypes.faculty.UpdateFacultyRequest) => ({ facultyId })],
    ['empty fields', ({ facultyId }: CoreTypes.faculty.UpdateFacultyRequest) => ({ facultyId, fields: {} })],
    [
      'invalid status',
      ({ facultyId }: CoreTypes.faculty.UpdateFacultyRequest) => ({ facultyId, fields: { status: 'invalid' } }),
    ],
  ])('rejects an invalid body with %s before calling the controller', async (_name, payload) => {
    const { updateFaculty, body, update } = await createFixture()

    const response = await update(payload(body))

    expect(response.statusCode).toBe(400)
    expect(getRequestServices).not.toHaveBeenCalled()
    expect(updateFaculty).not.toHaveBeenCalled()
  })

  it.each([
    { error: new Error('Service unavailable'), statusCode: 500, name: 'Internal Server Error' },
    { error: createHttpError.NotFound('Faculty not found'), statusCode: 404, name: 'Not Found' },
    { error: createHttpError.Conflict('Faculty already exists'), statusCode: 409, name: 'Conflict' },
  ])('returns $statusCode for a service failure', async ({ error, statusCode, name }) => {
    const { updateFaculty, body, update } = await createFixture()
    updateFaculty.mockRejectedValue(error)

    const response = await update()

    expect(response.statusCode).toBe(statusCode)
    expect(response.json()).toEqual({ error: name, statusCode, message: error.message })
    expect(updateFaculty).toHaveBeenCalledExactlyOnceWith(body)
  })

  it('returns 500 when request services cannot be resolved', async () => {
    const { updateFaculty, update } = await createFixture()
    vi.mocked(getRequestServices).mockImplementation(() => {
      throw new Error('Services unavailable')
    })

    const response = await update()

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({ message: 'Services unavailable' })
    expect(updateFaculty).not.toHaveBeenCalled()
  })

  it.each(['', 'Bearer invalid-token'])('rejects missing or invalid authorization: %s', async (authorization) => {
    const { updateFaculty, body, update } = await createFixture()

    const response = await update(body, { authorization })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toMatchObject({ message: 'Missing or invalid service token' })
    expect(getRequestServices).not.toHaveBeenCalled()
    expect(updateFaculty).not.toHaveBeenCalled()
  })
})
