import { config } from '@/config/env'
import { S3Client } from '@aws-sdk/client-s3'
import type { FastifyBaseLogger } from 'fastify'

import { createS3Service } from './s3.service'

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
    endpoint: config.services.aws.endpoint,
    credentials: {
      accessKeyId: config.services.aws.accessKeyId,
      secretAccessKey: config.services.aws.secretKeyId,
    },
    forcePathStyle: true,
  })

/**
 * Builds a request-scoped document storage service.
 *
 * @param logger - Request logger used to record storage failures.
 * @returns An S3-backed document storage service.
 */
export const buildS3Service = (logger: FastifyBaseLogger) => createS3Service(buildS3Client(), logger)

export type { S3ListedObject, S3ServiceType } from './s3.service'
