import { createEmailService } from '@/plugins/email/service/email.service'
import type { FastifyBaseLogger } from 'fastify'

export const buildEmailService = (logger: FastifyBaseLogger) => createEmailService(logger)

export type { EmailServiceType } from '@/plugins/email/service/email.service'
