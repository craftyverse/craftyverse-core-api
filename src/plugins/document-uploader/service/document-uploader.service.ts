import { config } from '@/config/env'
import type { S3ServiceType } from '@/infrastructure/s3'
import type { SqsServiceType } from '@/infrastructure/sqs'
import { validateFileName, validateFolderPath } from '@/plugins/document-uploader/service/util/document-object-key'
import { transformListedDocument } from '@/plugins/document-uploader/service/util/listed-document'
import type { CoreTypes } from '@craftyverse/types'
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'
import type { Readable } from 'node:stream'

/** Operations for uploading documents and retrieving a user's uploaded documents. */
export type DocumentUploaderServiceType = {
  /**
   * Uploads a document to object storage and schedules it for processing.
   *
   * @param args - Document ownership, destination, content, and media type.
   * @returns The stored object key and ID of the queued processing message.
   * @throws When validation, object storage, or message scheduling fails.
   */
  uploadDocument: (args: {
    userId: string
    folderPath: string
    fileName: string
    body: Readable
    contentType: string
  }) => Promise<{ objectKey: string; messageId: string }>

  /**
   * Lists metadata for every document stored for a user.
   *
   * @param args - User whose documents should be listed.
   * @returns Document metadata formatted for the list-documents response.
   * @throws When object storage cannot list the user's documents.
   */
  listDocuments: (args: { userId: string }) => Promise<{
    documents: CoreTypes.documentUploader.ListedDocument[]
  }>
}

/**
 * Creates the document uploader service with its storage and queue dependencies.
 *
 * @param S3Service - Object-storage operations used to upload and list documents.
 * @param SqsService - Queue operations used to schedule uploaded documents for processing.
 * @param logger - Request logger used to record scheduling failures.
 * @returns A document uploader service.
 */
export const createDocumentUploaderService = (
  S3Service: S3ServiceType,
  SqsService: SqsServiceType,
  logger: FastifyBaseLogger,
): DocumentUploaderServiceType => {
  /** Uploads a validated document and publishes its processing event. */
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

  /** Lists and formats all stored documents belonging to a user. */
  const listDocuments: DocumentUploaderServiceType['listDocuments'] = async ({ userId }) => {
    const objects = await S3Service.listObjects({
      bucketName: config.services.aws.s3.knowledgeBase.bucketName,
      userId,
    })

    const documents = transformListedDocument(objects)

    return { documents }
  }

  return {
    listDocuments,
    uploadDocument,
  }
}
