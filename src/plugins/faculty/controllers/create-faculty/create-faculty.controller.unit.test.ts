import accessTokenRouteLogging from '@/plugins/auth/hooks/auth.hook'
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
  const createFaculty = vi.fn<(body: CoreTypes.faculty.CreateFacultyRequest) => Promise<unknown>>()
  const logError = vi.fn()
  vi.mocked(getRequestServices).mockReset()
  vi.mocked(getRequestServices).mockReturnValue({ faculty: { createFaculty } } as unknown as ReturnType<
    typeof getRequestServices
  >)
  app.addHook('onRequest', async (request) => {
    request.log.error = logError
  })
  await app.register(accessTokenRouteLogging, { serviceToken: 'test-service-token' })
  await app.register(facultyPlugin)
  await app.ready()

  const body: CoreTypes.faculty.CreateFacultyRequest = {
    institutionId: '00000000-0000-4000-8000-000000000001',
    createdById: '00000000-0000-4000-8000-000000000002',
    name: 'Engineering',
    code: 'ENG',
    type: 'faculty',
    status: 'active',
    description: 'Engineering faculty',
  }
  const faculty: CoreTypes.faculty.CreateFacultyReply = {
    ...Value.Create(CoreTypes.faculty.CreateFacultyReplySchema),
    id: 'faculty-id',
    name: body.name,
    code: body.code,
    type: body.type,
    status: body.status,
    description: 'Engineering faculty',
  }
  const create = (payload: object = body, headers = { authorization: 'Bearer test-service-token' }) =>
    app.inject({ method: 'POST', url: '/faculty', payload, headers })

  return { createFaculty, logError, body, faculty, create }
}

describe('POST /faculty', () => {
  it.each([true, false])('creates a faculty (description present: %s)', async (description) => {
    const { createFaculty, logError, body, faculty, create } = await createFixture()
    if (!description) {
      delete body.description
      delete faculty.description
    }
    createFaculty.mockResolvedValue(faculty)

    const response = await create()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(faculty)
    expect(Value.Check(CoreTypes.faculty.CreateFacultyReplySchema, response.json())).toBe(true)
    expect(getRequestServices).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ body }))
    expect(createFaculty).toHaveBeenCalledExactlyOnceWith(body)
    expect(logError).not.toHaveBeenCalled()
  })

  it.each([undefined, null])('returns 502 and logs when the service returns %s', async (result) => {
    const { createFaculty, logError, body, create } = await createFixture()
    createFaculty.mockResolvedValue(result)

    const response = await create()

    expect(response.statusCode).toBe(502)
    expect(response.json()).toEqual({
      error: 'Bad Gateway',
      statusCode: 502,
      message: 'Failed to create faculty',
    })
    expect(createFaculty).toHaveBeenCalledExactlyOnceWith(body)
    expect(logError).toHaveBeenCalledWith({ message: 'Failed to create faculty' })
  })

  it.each([
    { error: new Error('Service unavailable'), statusCode: 500, name: 'Internal Server Error' },
    { error: createHttpError.Conflict('Faculty already exists'), statusCode: 409, name: 'Conflict' },
  ])('returns $statusCode for a service failure', async ({ error, statusCode, name }) => {
    const { createFaculty, body, create } = await createFixture()
    createFaculty.mockRejectedValue(error)

    const response = await create()

    expect(response.statusCode).toBe(statusCode)
    expect(response.json()).toEqual({ error: name, statusCode, message: error.message })
    expect(createFaculty).toHaveBeenCalledExactlyOnceWith(body)
  })

  it('returns 500 when request services cannot be resolved', async () => {
    const { createFaculty, create } = await createFixture()
    vi.mocked(getRequestServices).mockImplementation(() => {
      throw new Error('Services unavailable')
    })

    const response = await create()

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({ message: 'Services unavailable' })
    expect(createFaculty).not.toHaveBeenCalled()
  })

  it('rejects an invalid body before calling the service', async () => {
    const { createFaculty, create } = await createFixture()

    const response = await create({ name: 'Engineering' })

    expect(response.statusCode).toBe(400)
    expect(getRequestServices).not.toHaveBeenCalled()
    expect(createFaculty).not.toHaveBeenCalled()
  })

  it.each(['', 'Bearer invalid-token'])('rejects missing or invalid authorization: %s', async (authorization) => {
    const { createFaculty, body, create } = await createFixture()

    const response = await create(body, { authorization })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toMatchObject({ message: 'Missing or invalid service token' })
    expect(getRequestServices).not.toHaveBeenCalled()
    expect(createFaculty).not.toHaveBeenCalled()
  })
})
