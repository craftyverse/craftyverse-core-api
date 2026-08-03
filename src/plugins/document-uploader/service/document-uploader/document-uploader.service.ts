import { config } from '@/config/env'
import type { SqsServiceType } from '@/infrastructure/sqs'
import type { S3ServiceType } from '@/plugins/document-uploader/service/s3'
import { validateFolderPath } from '@/plugins/document-uploader/utils/document-object-key'
import { validateFileName } from '@/plugins/document-uploader/utils/document-object-key/document-object-key'
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'
import type { Readable } from 'node:stream'

export type DocumentUploaderServiceType = {
  uploadDocument: (args: {
    userId: string
    folderPath: string
    fileName: string
    body: Readable
    contentType: string
  }) => Promise<{ objectKey: string; messageId: string }>
}

export const createDocumentUploaderService = (
  S3Service: S3ServiceType,
  SqsService: SqsServiceType,
  logger: FastifyBaseLogger,
): DocumentUploaderServiceType => {
  const uploadDocument: DocumentUploaderServiceType['uploadDocument'] = async ({
    userId,
    folderPath,
    fileName,
    body,
    contentType,
  }) => {
    const bucketName = config.services.aws.s3.knowledgeBase.bucketName

    const validatedFolderPath = validateFolderPath(folderPath)
    const validatedFileName = validateFileName(fileName)

    const objectKey = ['documents', userId, validatedFolderPath, validatedFileName].filter(Boolean).join('/')

    // Step 1: Upload document to S3
    const uploadedDocument = await S3Service.uploadObject({
      bucketName,
      key: objectKey,
      body,
      contentType,
    })

    // Step 2: publish message to sqs
    const message = {
      schemaVersion: 1,
      eventType: 'document.uploaded',
      object: {
        bucketName: config.services.aws.s3.knowledgeBase.bucketName,
        key: objectKey,
        versionId: uploadedDocument.VersionId,
        eTag: uploadedDocument.ETag,
      },
      contentType,
    }

    const sqsResponse = await SqsService.sendSqsMessage({
      queueUrl: config.services.aws.sqs.documentQueueUrl,
      messageBody: JSON.stringify(message),
    })

    if (!sqsResponse.MessageId) {
      const message = 'Document was uploaded, but processing could not be scheduled'
      logger.error({ userId, message })
      throw createHttpError.BadGateway(message)
    }

    const response = {
      objectKey,
      messageId: sqsResponse.MessageId,
    }

    return response
  }

  return {
    uploadDocument,
  }
}
