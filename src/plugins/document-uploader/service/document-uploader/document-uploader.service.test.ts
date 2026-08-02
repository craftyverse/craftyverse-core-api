import { config } from '@/config/env'
import type { SqsServiceType } from '@/infrastructure/sqs'
import type { S3ServiceType } from '@/plugins/document-uploader/service/s3'
import Fastify from 'fastify'
import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createDocumentUploaderService } from './document-uploader.service'

vi.mock('node:crypto', () => ({
  randomUUID: vi.fn(),
}))

const randomUUIDMock = vi.mocked(randomUUID)

const createSubject = () => {
  const uploadObject = vi.fn<S3ServiceType['uploadObject']>()
  const sendSqsMessage = vi.fn<SqsServiceType['sendSqsMessage']>()
  const s3Service = {
    uploadObject,
  } satisfies S3ServiceType
  const sqsService = {
    sendSqsMessage,
  } satisfies SqsServiceType
  const logger = Fastify({ logger: false }).log

  uploadObject.mockResolvedValue({
    $metadata: {},
    Bucket: 'knowledge-base',
    Key: 'uploaded-object-key',
    ETag: 'etag-123',
    VersionId: 'version-123',
  })
  sendSqsMessage.mockResolvedValue({
    $metadata: {},
    MessageId: 'message-123',
  })

  return {
    sendSqsMessage,
    service: createDocumentUploaderService(s3Service, sqsService, logger),
    uploadObject,
  }
}

describe('createDocumentUploaderService', () => {
  beforeEach(() => {
    randomUUIDMock.mockReturnValue('11111111-1111-4111-8111-111111111111')
  })

  describe('FUNCTION - uploadDocument', () => {
    it('uploads the document, schedules processing, and returns its identifiers', async () => {
      const { sendSqsMessage, service, uploadObject } = createSubject()
      const body = Readable.from('document contents')

      await expect(
        service.uploadDocument({
          userId: 'user-123',
          folderPath: 'projects/2026',
          fileName: 'design.pdf',
          body,
          contentType: 'application/pdf',
        }),
      ).resolves.toEqual({
        objectKey: 'documents/user-123/projects/design.pdf',
        messageId: 'message-123',
      })

      expect(uploadObject).toHaveBeenCalledWith({
        bucketName: config.services.aws.s3.knowledgeBase.bucketName,
        key: 'documents/user-123/projects/design.pdf',
        body,
        contentType: 'application/pdf',
      })
      expect(sendSqsMessage).toHaveBeenCalledWith({
        queueUrl: config.services.aws.sqs.documentQueueUrl,
        messageBody: JSON.stringify({
          schemaVersion: 1,
          eventType: 'document.uploaded',
          object: {
            bucketName: config.services.aws.s3.knowledgeBase.bucketName,
            key: 'documents/user-123/projects/design.pdf',
            documentId: '11111111-1111-4111-8111-111111111111',
            versionId: 'version-123',
            eTag: 'etag-123',
          },
          contentType: 'application/pdf',
        }),
      })
      expect(uploadObject.mock.invocationCallOrder[0]).toBeLessThan(sendSqsMessage.mock.invocationCallOrder[0]!)
    })

    it('omits an empty folder path from the object key', async () => {
      const { service, uploadObject } = createSubject()

      await expect(
        service.uploadDocument({
          userId: 'user-123',
          folderPath: '',
          fileName: 'design.pdf',
          body: Readable.from('document contents'),
          contentType: 'application/pdf',
        }),
      ).resolves.toMatchObject({
        objectKey: 'documents/user-123/design.pdf',
      })

      expect(uploadObject).toHaveBeenCalledWith(
        expect.objectContaining({
          key: 'documents/user-123/design.pdf',
        }),
      )
    })

    it('rejects an invalid folder path before uploading', async () => {
      const { sendSqsMessage, service, uploadObject } = createSubject()

      await expect(
        service.uploadDocument({
          userId: 'user-123',
          folderPath: '../private',
          fileName: 'design.pdf',
          body: Readable.from('document contents'),
          contentType: 'application/pdf',
        }),
      ).rejects.toMatchObject({
        message: 'Invalid folder path',
        statusCode: 400,
      })

      expect(uploadObject).not.toHaveBeenCalled()
      expect(sendSqsMessage).not.toHaveBeenCalled()
    })

    it('rejects an invalid file name before uploading', async () => {
      const { sendSqsMessage, service, uploadObject } = createSubject()

      await expect(
        service.uploadDocument({
          userId: 'user-123',
          folderPath: 'projects',
          fileName: '../design.pdf',
          body: Readable.from('document contents'),
          contentType: 'application/pdf',
        }),
      ).rejects.toMatchObject({
        message: 'Invalid file name',
        statusCode: 400,
      })

      expect(uploadObject).not.toHaveBeenCalled()
      expect(sendSqsMessage).not.toHaveBeenCalled()
    })

    it('propagates an upload failure without scheduling processing', async () => {
      const { sendSqsMessage, service, uploadObject } = createSubject()
      const uploadError = new Error('S3 upload failed')
      uploadObject.mockRejectedValue(uploadError)

      await expect(
        service.uploadDocument({
          userId: 'user-123',
          folderPath: 'projects',
          fileName: 'design.pdf',
          body: Readable.from('document contents'),
          contentType: 'application/pdf',
        }),
      ).rejects.toBe(uploadError)

      expect(sendSqsMessage).not.toHaveBeenCalled()
    })

    it('propagates a queue failure after uploading the document', async () => {
      const { sendSqsMessage, service, uploadObject } = createSubject()
      const queueError = new Error('SQS request failed')
      sendSqsMessage.mockRejectedValue(queueError)

      await expect(
        service.uploadDocument({
          userId: 'user-123',
          folderPath: 'projects',
          fileName: 'design.pdf',
          body: Readable.from('document contents'),
          contentType: 'application/pdf',
        }),
      ).rejects.toBe(queueError)

      expect(uploadObject).toHaveBeenCalledOnce()
    })

    it('throws a bad gateway error when processing is not scheduled', async () => {
      const { sendSqsMessage, service } = createSubject()
      sendSqsMessage.mockResolvedValue({
        $metadata: {},
      })

      await expect(
        service.uploadDocument({
          userId: 'user-123',
          folderPath: 'projects',
          fileName: 'design.pdf',
          body: Readable.from('document contents'),
          contentType: 'application/pdf',
        }),
      ).rejects.toMatchObject({
        message: 'Document was uploaded, but processing could not be scheduled',
        statusCode: 502,
      })
    })
  })
})
