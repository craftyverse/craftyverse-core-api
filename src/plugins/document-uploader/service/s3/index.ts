import { config } from '@/config/env'
import { createS3Service } from '@/plugins/document-uploader/service/s3/s3.service'
import { S3Client } from '@aws-sdk/client-s3'
import type { FastifyBaseLogger } from 'fastify'

/**
 * Creates an S3 client configured for the application's object storage
 * endpoint. Path-style addressing supports AWS S3 as well as compatible local
 * and hosted storage providers.
 *
 * @returns A configured S3 client.
 */
export const buildS3Client = () =>
  new S3Client({
    region: config.services.aws.region,
    endpoint: config.services.aws.s3.endpoint,
    forcePathStyle: true,
  })

/**
 * Builds a request-scoped document storage service.
 *
 * @param logger - Request logger used to record storage failures.
 * @returns An S3-backed document storage service.
 */
export const buildS3Service = (logger: FastifyBaseLogger) => createS3Service(buildS3Client(), logger)

export type { S3ServiceType } from '@/plugins/document-uploader/service/s3/s3.service'
