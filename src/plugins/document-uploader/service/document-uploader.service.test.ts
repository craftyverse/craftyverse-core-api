import { config } from '@/config/env'
import type { S3ServiceType } from '@/infrastructure/s3'
import type { SqsServiceType } from '@/infrastructure/sqs'
import { createDocumentUploaderService } from '@/plugins/document-uploader/service/document-uploader.service'
import Fastify from 'fastify'
import { Readable } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'

const createSubject = () => {
  const listObjects = vi.fn<S3ServiceType['listObjects']>()
  const uploadObject = vi.fn<S3ServiceType['uploadObject']>()
  const sendSqsMessage = vi.fn<SqsServiceType['sendSqsMessage']>()
  const s3Service = {
    listObjects,
    uploadObject,
  } satisfies S3ServiceType
  const sqsService = {
    sendSqsMessage,
  } satisfies SqsServiceType
  const logger = Fastify({ logger: false }).log

  uploadObject.mockImplementation(async ({ body }) => {
    for await (const chunk of body) {
      void chunk
    }

    return {
      $metadata: {},
      Bucket: 'knowledge-base',
      Key: 'uploaded-object-key',
      ETag: 'etag-123',
      Location: 'https://knowledge-base.s3.example.com/documents/user-123/projects/2026/design.pdf',
      VersionId: 'version-123',
    }
  })
  sendSqsMessage.mockResolvedValue({
    $metadata: {},
    MessageId: 'message-123',
  })

  return {
    listObjects,
    sendSqsMessage,
    service: createDocumentUploaderService(s3Service, sqsService, logger),
    uploadObject,
  }
}

describe('createDocumentUploaderService', () => {
  describe('FUNCTION - listDocuments', () => {
    it('returns metadata for the files belonging to the user', async () => {
      const { listObjects, service } = createSubject()
      listObjects.mockResolvedValue([
        {
          objectKey: 'documents/user-123/projects/Design.PDF',
          size: 1024,
          lastModified: new Date('2026-08-03T01:02:03.000Z'),
          eTag: 'etag-123',
        },
        {
          objectKey: 'documents/user-123/notes',
          size: 0,
        },
      ])

      await expect(service.listDocuments({ userId: 'user-123' })).resolves.toEqual({
        documents: [
          {
            objectKey: 'documents/user-123/projects/Design.PDF',
            fileName: 'Design.PDF',
            fileType: 'pdf',
            size: 1024,
            lastModified: '2026-08-03T01:02:03.000Z',
            eTag: 'etag-123',
          },
          {
            objectKey: 'documents/user-123/notes',
            fileName: 'notes',
            fileType: '',
            size: 0,
          },
        ],
      })

      expect(listObjects).toHaveBeenCalledWith({
        bucketName: config.services.aws.s3.knowledgeBase.bucketName,
        userId: 'user-123',
      })
    })

    it('returns an empty list when S3 has no files', async () => {
      const { listObjects, service } = createSubject()
      listObjects.mockResolvedValue([])

      await expect(service.listDocuments({ userId: 'user-123' })).resolves.toEqual({ documents: [] })
    })
  })

  describe('FUNCTION - uploadDocument', () => {
    it('uploads the document, schedules processing, and returns its identifiers', async () => {
      const { sendSqsMessage, service, uploadObject } = createSubject()
      const body = Readable.from('document contents')

      await expect(
        service.uploadDocument({
          bucketName: config.services.aws.s3.knowledgeBase.bucketName,
          userId: 'user-123',
          folderPath: 'projects/2026',
          fileName: 'design.pdf',
          body,
          contentType: 'application/pdf',
        }),
      ).resolves.toEqual({
        objectKey: 'documents/user-123/projects/2026/design.pdf',
        url: 'https://knowledge-base.s3.example.com/documents/user-123/projects/2026/design.pdf',
        messageId: 'message-123',
        fileSize: Buffer.byteLength('document contents').toString(),
      })

      expect(uploadObject).toHaveBeenCalledWith({
        bucketName: config.services.aws.s3.knowledgeBase.bucketName,
        key: 'documents/user-123/projects/2026/design.pdf',
        body: expect.any(Readable),
        contentType: 'application/pdf',
      })
      expect(sendSqsMessage).toHaveBeenCalledWith({
        queueUrl: config.services.aws.sqs.documentQueueUrl,
        messageBody: JSON.stringify({
          schemaVersion: 1,
          eventType: 'document.uploaded',
          object: {
            bucketName: config.services.aws.s3.knowledgeBase.bucketName,
            key: 'documents/user-123/projects/2026/design.pdf',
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
          bucketName: config.services.aws.s3.knowledgeBase.bucketName,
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
          bucketName: config.services.aws.s3.knowledgeBase.bucketName,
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
          bucketName: config.services.aws.s3.knowledgeBase.bucketName,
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

    it('throws a bad gateway error when S3 does not return a document URL', async () => {
      const { sendSqsMessage, service, uploadObject } = createSubject()
      uploadObject.mockResolvedValue({
        $metadata: {},
        Bucket: 'knowledge-base',
        Key: 'uploaded-object-key',
        ETag: 'etag-123',
        VersionId: 'version-123',
      })

      await expect(
        service.uploadDocument({
          bucketName: config.services.aws.s3.knowledgeBase.bucketName,
          userId: 'user-123',
          folderPath: 'projects',
          fileName: 'design.pdf',
          body: Readable.from('document contents'),
          contentType: 'application/pdf',
        }),
      ).rejects.toMatchObject({
        message: 'S3 did not return a document URL',
        statusCode: 502,
      })

      expect(sendSqsMessage).not.toHaveBeenCalled()
    })

    it('propagates an upload failure without scheduling processing', async () => {
      const { sendSqsMessage, service, uploadObject } = createSubject()
      const uploadError = new Error('S3 upload failed')
      uploadObject.mockRejectedValue(uploadError)

      await expect(
        service.uploadDocument({
          bucketName: config.services.aws.s3.knowledgeBase.bucketName,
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
          bucketName: config.services.aws.s3.knowledgeBase.bucketName,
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
          bucketName: config.services.aws.s3.knowledgeBase.bucketName,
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
