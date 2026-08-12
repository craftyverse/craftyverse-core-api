import { userRepository } from '@/models/repositories'
import { describe, expect, it } from 'vitest'

const serviceTokenHeaders = {
  authorization: 'Bearer test-service-token',
}

const createUser = () =>
  userRepository.save(
    userRepository.create({
      auth0UserId: 'auth0|123',
      email: 'ada@example.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      role: 'student',
      status: 'verified',
    }),
  )

describe('listDocumentsController', () => {
  it('returns all documents belonging to the requested user', async () => {
    const user = await createUser()
    globalThis.documentUploaderService.listDocuments.mockResolvedValue({
      documents: [
        {
          objectKey: `documents/${user.id}/projects/2026/design.pdf`,
          fileName: 'design.pdf',
          fileType: 'pdf',
          size: 1024,
          lastModified: '2026-08-03T01:02:03.000Z',
          eTag: 'etag-123',
        },
      ],
    })

    const response = await globalThis.app.inject({
      headers: serviceTokenHeaders,
      method: 'POST',
      payload: { userEmail: user.email },
      url: '/document-uploader/',
    })

    expect(response.statusCode).toBe(200)
    expect(globalThis.documentUploaderService.listDocuments).toHaveBeenCalledWith({ userId: user.id })
    expect(response.json()).toMatchObject({
      documents: [
        {
          objectKey: `documents/${user.id}/projects/2026/design.pdf`,
          fileName: 'design.pdf',
          fileType: 'pdf',
          size: 1024,
          lastModified: '2026-08-03T01:02:03.000Z',
          eTag: 'etag-123',
        },
      ],
      user: {
        auth0UserId: 'auth0|123',
        email: 'ada@example.com',
        firstName: 'Ada',
        id: user.id,
        lastName: 'Lovelace',
        role: 'student',
        status: 'verified',
      },
    })
  })

  it('returns not found when the requested user does not exist', async () => {
    const response = await globalThis.app.inject({
      headers: serviceTokenHeaders,
      method: 'POST',
      payload: { userEmail: 'missing@example.com' },
      url: '/document-uploader/',
    })

    expect(response.statusCode).toBe(404)
    expect(response.json()).toMatchObject({
      error: 'Not Found',
      message: 'The provided user does not exists',
      statusCode: 404,
    })
    expect(globalThis.documentUploaderService.listDocuments).not.toHaveBeenCalled()
  })

  it('returns document-service failures', async () => {
    const user = await createUser()
    globalThis.documentUploaderService.listDocuments.mockRejectedValue(new Error('S3 listing failed'))

    const response = await globalThis.app.inject({
      headers: serviceTokenHeaders,
      method: 'POST',
      payload: { userEmail: user.email },
      url: '/document-uploader/',
    })

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({
      error: 'Internal Server Error',
      message: 'S3 listing failed',
      statusCode: 500,
    })
    expect(globalThis.documentUploaderService.listDocuments).toHaveBeenCalledWith({ userId: user.id })
  })

  it('returns a validation error when userEmail is not provided', async () => {
    const response = await globalThis.app.inject({
      headers: serviceTokenHeaders,
      method: 'POST',
      payload: {},
      url: '/document-uploader/',
    })

    expect(response.statusCode).toBe(400)
    expect(globalThis.documentUploaderService.listDocuments).not.toHaveBeenCalled()
  })

  it('rejects requests without the service token', async () => {
    const user = await createUser()

    const response = await globalThis.app.inject({
      method: 'POST',
      payload: { userEmail: user.email },
      url: '/document-uploader/',
    })

    expect(response.statusCode).toBe(401)
    expect(globalThis.documentUploaderService.listDocuments).not.toHaveBeenCalled()
  })
})
