import { userRepository } from '@/models/repositories'
import type { DocumentUploaderServiceType } from '@/plugins/document-uploader/service/document-uploader'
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
}

const multipartRequest = ({
  fileFieldName = 'file',
  fileName = 'design.pdf',
  fileBody = 'document contents',
  folderPath = 'projects/2026',
  userEmail = 'ada@example.com',
}: MultipartOptions = {}): Pick<InjectOptions, 'headers' | 'payload'> => {
  const boundary = 'craftyverse-test-boundary'
  const parts: string[] = []

  if (folderPath !== null) {
    parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="folderPath"\r\n\r\n${folderPath}\r\n`)
  }

  if (userEmail !== null) {
    parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="userEmail"\r\n\r\n${userEmail}\r\n`)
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
  it('uploads a multipart document and returns its identifiers and user', async () => {
    const user = await createUser()
    globalThis.documentUploaderService.uploadDocument.mockImplementation(
      async ({ body }: Parameters<DocumentUploaderServiceType['uploadDocument']>[0]) => {
        for await (const chunk of body) {
          // Drain the upload as the real document service does.
          void chunk
        }

        return {
          messageId: 'message-123',
          objectKey: 'documents/user-123/projects/2026/design.pdf',
        }
      },
    )

    const response = await globalThis.app.inject({
      ...multipartRequest(),
      method: 'POST',
      url: '/document-uploader/upload',
    })

    expect(response.statusCode).toBe(201)
    expect(globalThis.documentUploaderService.uploadDocument).toHaveBeenCalledWith({
      body: expect.any(Object),
      contentType: 'application/pdf',
      fileName: 'design.pdf',
      folderPath: 'projects/2026',
      userId: user.id,
    })
    expect(response.json()).toMatchObject({
      fileSize: Buffer.byteLength('document contents').toString(),
      messageId: 'message-123',
      objectKey: 'documents/user-123/projects/2026/design.pdf',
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
      message: 'folderPath and userEmail does not exist',
      statusCode: 500,
    })
    expect(globalThis.documentUploaderService.uploadDocument).not.toHaveBeenCalled()
  })

  it('rejects a file without a user email', async () => {
    const response = await globalThis.app.inject({
      ...multipartRequest({ userEmail: null }),
      method: 'POST',
      url: '/document-uploader/upload',
    })

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({
      error: 'Internal Server Error',
      message: 'folderPath and userEmail does not exist',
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
