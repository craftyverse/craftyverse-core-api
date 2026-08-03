import { buildSqsService } from '@/infrastructure/sqs'
import { createDocumentUploaderService } from '@/plugins/document-uploader/service/document-uploader/document-uploader.service'
import { buildS3Service } from '@/plugins/document-uploader/service/s3'
import type { FastifyBaseLogger } from 'fastify'

export const buildDocumentUploaderService = (logger: FastifyBaseLogger) =>
  createDocumentUploaderService(buildS3Service(logger), buildSqsService(logger), logger)

export type { DocumentUploaderServiceType } from '@/plugins/document-uploader/service/document-uploader/document-uploader.service'
