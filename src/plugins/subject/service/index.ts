import { createSubjectService } from '@/plugins/subject/service/subject.service'
import type { FastifyBaseLogger } from 'fastify'

export type { SubjectServiceType } from '@/plugins/subject/service/subject.service'

export const buildSubjectService = (logger: FastifyBaseLogger) => createSubjectService(logger)
