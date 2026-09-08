import { createFacultyService } from '@/plugins/faculty/service/faculty.service'
import type { FastifyBaseLogger } from 'fastify'

export type { FacultyServiceType } from '@/plugins/faculty/service/faculty.service'

export const buildFacultyService = (logger: FastifyBaseLogger) => createFacultyService(logger)
