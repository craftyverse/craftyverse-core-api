import { config } from '@/config/env'
import { createSqsService } from '@/infrastructure/sqs/sqs.service'
import { SQSClient } from '@aws-sdk/client-sqs'
import type { FastifyBaseLogger } from 'fastify'

export const buildSqsClient = () =>
  new SQSClient({
    region: config.services.aws.region,
  })

export const buildSqsService = (logger: FastifyBaseLogger) => createSqsService(buildSqsClient(), logger)

export type { SqsServiceType } from '@/infrastructure/sqs/sqs.service'
