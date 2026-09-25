import { userRepository } from '@/models/repositories'
import type { DocumentUploaderServiceType } from '@/plugins/document-uploader/service'
import type { InjectOptions } from 'fastify'
import { describe, expect, it } from 'vitest'

const serviceTokenHeaders = {
  authorization: 'Bearer test-service-token',
}

type MultipartOptions = {
  fileFieldName?: string | null
  fileName?: string
  fileBody?: string
  folderPath?: string | null
  userEmail?: string | null
  userId?: string | null
  bucketName?: string | null
}

const multipartRequest = ({
  fileFieldName = 'file',
  fileName = 'design.pdf',
  fileBody = 'document contents',
  folderPath = 'projects/2026',
  userEmail = 'ada@example.com',
  userId = null,
  bucketName = 'request-upload-bucket',
}: MultipartOptions = {}): Pick<InjectOptions, 'headers' | 'payload'> => {
  const boundary = 'craftyverse-test-boundary'
  const parts: string[] = []

  if (folderPath !== null) {
    parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="folderPath"\r\n\r\n${folderPath}\r\n`)
  }

  if (userEmail !== null) {
    parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="userEmail"\r\n\r\n${userEmail}\r\n`)
  }

  if (userId !== null) {
    parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="userId"\r\n\r\n${userId}\r\n`)
  }

  if (bucketName !== null) {
    parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="bucketName"\r\n\r\n${bucketName}\r\n`)
  }

  if (fileFieldName !== null) {
    parts.push(
      `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="${fileFieldName}"; filename="${fileName}"\r\n` +
        'Content-Type: application/pdf\r\n\r\n' +
        `${fileBody}\r\n`,
    )
  }

  parts.push(`--${boundary}--\r\n`)

  return {
    headers: {
      ...serviceTokenHeaders,
      'content-type': `multipart/form-data; boundary=${boundary}`,
    },
    payload: parts.join(''),
  }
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

describe('uploadDocumentController', () => {
  it.each(['userEmail', 'userId', 'both'] as const)(
    'uploads a multipart document using %s and returns its identifiers and URL',
    async (identity) => {
      const user = identity !== 'userId' ? await createUser() : null
      const userId = identity === 'userEmail' ? user!.id : 'user-from-request'
      globalThis.documentUploaderService.uploadDocument.mockImplementation(
        async ({ body }: Parameters<DocumentUploaderServiceType['uploadDocument']>[0]) => {
          for await (const chunk of body) {
            // Drain the upload as the real document service does.
            void chunk
          }

          return {
            fileSize: Buffer.byteLength('document contents').toString(),
            messageId: 'message-123',
            objectKey: 'documents/user-123/projects/2026/design.pdf',
            url: 'https://knowledge-base.s3.example.com/documents/user-123/projects/2026/design.pdf',
          }
        },
      )

      const response = await globalThis.app.inject({
        ...multipartRequest({
          userEmail: identity === 'userId' ? null : 'ada@example.com',
          userId: identity === 'userEmail' ? null : userId,
        }),
        method: 'POST',
        url: '/document-uploader/upload',
      })

      expect(response.statusCode).toBe(201)
      expect(globalThis.documentUploaderService.uploadDocument).toHaveBeenCalledWith({
        body: expect.any(Object),
        bucketName: 'request-upload-bucket',
        contentType: 'application/pdf',
        fileName: 'design.pdf',
        folderPath: 'projects/2026',
        userId,
      })
      expect(response.json()).toEqual({
        fileSize: Buffer.byteLength('document contents').toString(),
        messageId: 'message-123',
        objectKey: 'documents/user-123/projects/2026/design.pdf',
        url: 'https://knowledge-base.s3.example.com/documents/user-123/projects/2026/design.pdf',
      })
    },
  )

  it('rejects non-multipart content before calling the upload service', async () => {
    const response = await globalThis.app.inject({
      headers: {
        ...serviceTokenHeaders,
        'content-type': 'application/json',
      },
      method: 'POST',
      payload: JSON.stringify({}),
      url: '/document-uploader/upload',
    })

    expect(response.statusCode).toBe(415)
    expect(response.json()).toMatchObject({
      error: 'Unsupported Media Type',
      message: 'Contents must be a file',
      statusCode: 415,
    })
    expect(globalThis.documentUploaderService.uploadDocument).not.toHaveBeenCalled()
  })

  it('rejects a multipart request without a file', async () => {
    const response = await globalThis.app.inject({
      ...multipartRequest({ fileFieldName: null }),
      method: 'POST',
      url: '/document-uploader/upload',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      error: 'Bad Request',
      message: 'A file is required',
      statusCode: 400,
    })
    expect(globalThis.documentUploaderService.uploadDocument).not.toHaveBeenCalled()
  })

  it('rejects a file submitted under the wrong multipart field name', async () => {
    const response = await globalThis.app.inject({
      ...multipartRequest({ fileFieldName: 'document' }),
      method: 'POST',
      url: '/document-uploader/upload',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      error: 'Bad Request',
      message: 'he uploaded file must use the field name "file"',
      statusCode: 400,
    })
    expect(globalThis.documentUploaderService.uploadDocument).not.toHaveBeenCalled()
  })

  it('rejects a file without a folder path', async () => {
    const response = await globalThis.app.inject({
      ...multipartRequest({ folderPath: null }),
      method: 'POST',
      url: '/document-uploader/upload',
    })

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({
      error: 'Internal Server Error',
      message: 'Insufficient information to upload document',
      statusCode: 500,
    })
    expect(globalThis.documentUploaderService.uploadDocument).not.toHaveBeenCalled()
  })

  it('rejects a file without a user email or user ID', async () => {
    const response = await globalThis.app.inject({
      ...multipartRequest({ userEmail: null }),
      method: 'POST',
      url: '/document-uploader/upload',
    })

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({
      error: 'Internal Server Error',
      message: 'Insufficient information to upload document',
      statusCode: 500,
    })
    expect(globalThis.documentUploaderService.uploadDocument).not.toHaveBeenCalled()
  })

  it('rejects a file without a bucket name', async () => {
    const response = await globalThis.app.inject({
      ...multipartRequest({ bucketName: null }),
      method: 'POST',
      url: '/document-uploader/upload',
    })

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({
      error: 'Internal Server Error',
      message: 'Insufficient information to upload document',
      statusCode: 500,
    })
    expect(globalThis.documentUploaderService.uploadDocument).not.toHaveBeenCalled()
  })

  it('rejects the upload when the provided user does not exist', async () => {
    const response = await globalThis.app.inject({
      ...multipartRequest(),
      method: 'POST',
      url: '/document-uploader/upload',
    })

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({
      error: 'Internal Server Error',
      message: 'provided user does not exist',
      statusCode: 500,
    })
    expect(globalThis.documentUploaderService.uploadDocument).not.toHaveBeenCalled()
  })

  it('returns upload-service failures', async () => {
    await createUser()
    globalThis.documentUploaderService.uploadDocument.mockRejectedValue(new Error('S3 upload failed'))

    const response = await globalThis.app.inject({
      ...multipartRequest(),
      method: 'POST',
      url: '/document-uploader/upload',
    })

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({
      error: 'Internal Server Error',
      message: 'S3 upload failed',
      statusCode: 500,
    })
  })

  it('rejects requests without the service token before processing multipart data', async () => {
    const request = multipartRequest()
    const response = await globalThis.app.inject({
      ...request,
      headers: {
        'content-type': request.headers!['content-type'],
      },
      method: 'POST',
      url: '/document-uploader/upload',
    })

    expect(response.statusCode).toBe(401)
    expect(globalThis.documentUploaderService.uploadDocument).not.toHaveBeenCalled()
  })
})
