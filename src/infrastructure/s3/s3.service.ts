import {
  GetObjectCommand,
  ListObjectsV2Command,
  S3ServiceException,
  type CompleteMultipartUploadCommandOutput,
  type S3Client,
} from '@aws-sdk/client-s3'
import { Upload } from '@aws-sdk/lib-storage'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'
import type { Readable } from 'node:stream'

export type S3ListedObject = {
  objectKey: string
  size: number
  lastModified?: Date
  eTag?: string
}

/**
 * Operations used to persist documents in S3-compatible object storage.
 */
export type S3ServiceType = {
  /**
   * Uploads a document stream to an S3-compatible bucket.
   *
   * @param params - Storage destination and document stream.
   * @param params.bucketName - Name of the destination bucket.
   * @param params.key - Object key to assign to the uploaded document.
   * @param params.body - Document stream to upload.
   * @param params.contentType - MIME type to store with the document.
   * @returns The uploaded object's version ID when bucket versioning supplies one.
   * @throws When the upload is unsuccessful.
   */
  uploadObject: (params: {
    bucketName: string
    key: string
    body: Readable
    contentType: string
  }) => Promise<CompleteMultipartUploadCommandOutput>

  listObjects: (params: {
    bucketName: string
    userId?: string
    prefix?: string
    delimiter?: string
  }) => Promise<S3ListedObject[]>

  /**
   * Creates a temporary URL that a browser can use to read a private object.
   *
   * @param params - Object to read and how long the URL should remain valid.
   * @param params.bucketName - Bucket that stores the object.
   * @param params.key - Object key to read.
   * @param params.expiresInSeconds - Lifetime of the URL in seconds.
   * @returns A presigned GET URL for the object.
   */
  presignGetObject: (params: { bucketName: string; key: string; expiresInSeconds?: number }) => Promise<string>
}

/**
 * Creates a document storage service backed by the supplied S3 client.
 *
 * Supplying the client separately keeps provider configuration outside the
 * service and allows callers to substitute an S3-compatible implementation.
 *
 * @param s3Client - Client used to send S3 commands.
 * @param logger - Logger used to record storage failures.
 * @returns A service for uploading local documents to object storage.
 */
export const createS3Service = (s3Client: S3Client, logger: FastifyBaseLogger): S3ServiceType => {
  /**
   * Executes an S3 operation and records recognised provider failures.
   *
   * @param command - Deferred S3 operation to execute.
   * @returns The successful operation response.
   * @throws BadGateway when the command fails outside the S3 provider.
   */
  const executeS3Command = async <S3Response>(command: () => Promise<S3Response>): Promise<S3Response> => {
    try {
      return await command()
    } catch (error) {
      if (error instanceof S3ServiceException && error.name === 'EntityTooLarge') {
        const message = 'Error from S3: The file was too large'
        logger.error({ message })
      } else if (error instanceof S3ServiceException) {
        const message = 'Error uploading file'
        logger.error({ message })
      } else {
        throw createHttpError.BadGateway('S3 not available')
      }

      throw error
    }
  }

  /**
   * Streams a local document to S3 using a managed multipart upload.
   */
  const uploadObject: S3ServiceType['uploadObject'] = async ({ bucketName, key, body, contentType }) => {
    const chunkSize = 10 * 1024 * 1024 // 10mb chunks
    const upload = new Upload({
      client: s3Client,
      params: {
        Bucket: bucketName,
        Key: key,
        Body: body,
        ContentType: contentType,
      },
      partSize: chunkSize,
      queueSize: 4,
      leavePartsOnError: false,
    })

    const response = await executeS3Command(() => upload.done())

    return response
  }

  const listObjects: S3ServiceType['listObjects'] = async ({ bucketName, userId, prefix, delimiter }) => {
    const command = new ListObjectsV2Command({
      Bucket: bucketName,
      Prefix: userId ? `documents/${userId}/` : prefix,
      Delimiter: delimiter,
    })

    const response = await executeS3Command(() => s3Client.send(command))

    return (response.Contents ?? []).flatMap((object) => {
      if (!object.Key) {
        return []
      }

      return [
        {
          objectKey: object.Key,
          size: object.Size ?? 0,
          ...(object.LastModified && { lastModified: object.LastModified }),
          ...(object.ETag && { eTag: object.ETag }),
        },
      ]
    })
  }

  const presignGetObject: S3ServiceType['presignGetObject'] = ({ bucketName, key, expiresInSeconds = 60 * 60 }) =>
    getSignedUrl(s3Client, new GetObjectCommand({ Bucket: bucketName, Key: key }), { expiresIn: expiresInSeconds })

  return {
    uploadObject,
    listObjects,
    presignGetObject,
  }
}
