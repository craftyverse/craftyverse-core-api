import { createInstitutionService } from '@/plugins/institution/service/institution.service'
import type { FastifyBaseLogger } from 'fastify'

export type { InstitutionServiceType } from '@/plugins/institution/service/institution.service'

export const buildInstitutionService = (logger: FastifyBaseLogger) => createInstitutionService(logger)
