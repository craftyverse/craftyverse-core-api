import accessTokenRouteLogging from '@/plugins/auth/hooks/auth.hook'
import {
  retrieveFacultyController,
  RetrieveFacultyRouteOptions,
  RetrieveFacultySchema,
} from '@/plugins/faculty/controllers/retrieve-faculty/retrieve-faculty.controller'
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
  const retrieveFaculty = vi.fn<(id: string) => Promise<CoreTypes.faculty.RetrieveFacultyReply>>()
  vi.mocked(getRequestServices).mockReset()
  vi.mocked(getRequestServices).mockReturnValue({ faculty: { retrieveFaculty } } as unknown as ReturnType<
    typeof getRequestServices
  >)
  await app.register(accessTokenRouteLogging, { serviceToken: 'test-service-token' })
  await app.register(facultyPlugin)
  await app.ready()

  const facultyId = '00000000-0000-4000-8000-000000000001'
  const faculty: CoreTypes.faculty.RetrieveFacultyReply = {
    ...Value.Create(CoreTypes.faculty.RetrieveFacultyReplySchema),
    id: facultyId,
    name: 'Engineering',
    code: 'ENG',
    type: 'faculty',
    status: 'active',
    description: 'Engineering faculty',
    iconKey: 'graduation-cap',
    colorKey: '#883AE1',
  }
  const retrieve = (id = facultyId, headers: Record<string, string> = { authorization: 'Bearer test-service-token' }) =>
    app.inject({ method: 'GET', url: `/faculty/${id}`, headers })

  return { app, retrieveFaculty, facultyId, faculty, retrieve }
}

describe('GET /faculty/:facultyId', () => {
  it('declares the retrieve schemas and requires an access token', () => {
    expect(RetrieveFacultyRouteOptions.config.requiresAccessToken).toBe(true)
    expect(RetrieveFacultyRouteOptions.schema).toBe(RetrieveFacultySchema)
    expect(RetrieveFacultySchema.params).toBe(CoreTypes.faculty.RetrieveFacultyParamSchema)
    expect(RetrieveFacultySchema.response).toEqual({ 200: CoreTypes.faculty.RetrieveFacultyReplySchema })
  })

  it.each([true, false])('retrieves a faculty (optional fields present: %s)', async (includeOptionalFields) => {
    const { retrieveFaculty, facultyId, faculty, retrieve } = await createFixture()
    if (!includeOptionalFields) {
      delete faculty.description
      delete faculty.iconKey
      delete faculty.colorKey
    }
    retrieveFaculty.mockResolvedValue(faculty)

    const response = await retrieve()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(faculty)
    expect(Value.Check(CoreTypes.faculty.RetrieveFacultyReplySchema, response.json())).toBe(true)
    expect(getRequestServices).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ params: { facultyId } }))
    expect(retrieveFaculty).toHaveBeenCalledExactlyOnceWith(facultyId)
  })

  it.each([
    { error: createHttpError.BadRequest('no valid faculty id provided'), statusCode: 400, name: 'Bad Request' },
    { error: createHttpError.NotFound('Faculty not found'), statusCode: 404, name: 'Not Found' },
    { error: new Error('Service unavailable'), statusCode: 500, name: 'Internal Server Error' },
  ])('returns $statusCode for a service failure', async ({ error, statusCode, name }) => {
    const { retrieveFaculty, facultyId, retrieve } = await createFixture()
    retrieveFaculty.mockRejectedValue(error)

    const response = await retrieve()

    expect(response.statusCode).toBe(statusCode)
    expect(response.json()).toEqual({ error: name, statusCode, message: error.message })
    expect(retrieveFaculty).toHaveBeenCalledExactlyOnceWith(facultyId)
  })

  it('returns 500 when request services cannot be resolved', async () => {
    const { retrieveFaculty, retrieve } = await createFixture()
    vi.mocked(getRequestServices).mockImplementation(() => {
      throw new Error('Services unavailable')
    })

    const response = await retrieve()

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({ message: 'Services unavailable' })
    expect(retrieveFaculty).not.toHaveBeenCalled()
  })

  it('rejects missing params and logs the error', async () => {
    const { retrieveFaculty } = await createFixture()
    const logError = vi.fn()
    const request = { log: { error: logError } } as unknown as Parameters<typeof retrieveFacultyController>[0]
    const reply = { status: vi.fn(), send: vi.fn() } as unknown as Parameters<typeof retrieveFacultyController>[1]
    const message = 'There is insufficient data to retrieve requested resources'

    await expect(retrieveFacultyController(request, reply)).rejects.toMatchObject({ statusCode: 400, message })

    expect(logError).toHaveBeenCalledExactlyOnceWith({ message })
    expect(retrieveFaculty).not.toHaveBeenCalled()
    expect(reply.status).not.toHaveBeenCalled()
    expect(reply.send).not.toHaveBeenCalled()
  })

  it('delegates an empty faculty ID to the service for validation', async () => {
    const { retrieveFaculty, retrieve } = await createFixture()
    retrieveFaculty.mockRejectedValue(createHttpError.BadRequest('no valid faculty id provided'))

    const response = await retrieve('')

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ message: 'no valid faculty id provided' })
    expect(retrieveFaculty).toHaveBeenCalledExactlyOnceWith('')
  })

  it('registers retrieval alongside the institution faculty list route', async () => {
    const { app } = await createFixture()

    expect(app.hasRoute({ method: 'GET', url: '/faculty/:facultyId' })).toBe(true)
    expect(app.hasRoute({ method: 'GET', url: '/faculty/institution/:institutionId' })).toBe(true)
  })

  it.each([{}, { authorization: 'Bearer invalid-token' }, { authorization: 'Basic test-service-token' }])(
    'rejects unauthorized requests: %j',
    async (headers) => {
      const { retrieveFaculty, facultyId, retrieve } = await createFixture()

      const response = await retrieve(facultyId, headers)

      expect(response.statusCode).toBe(401)
      expect(response.json()).toEqual({
        error: 'Unauthorized',
        statusCode: 401,
        message: 'Missing or invalid service token',
      })
      expect(getRequestServices).not.toHaveBeenCalled()
      expect(retrieveFaculty).not.toHaveBeenCalled()
    },
  )
})
