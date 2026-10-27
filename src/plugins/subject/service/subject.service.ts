import { transformSubject } from '@/dto/subject-response'
import { throwPostgresHttpError } from '@/errors/postgres-error'
import { subjectRepository } from '@/models/repositories'
import { transformSearchSubjectReply, type SearchSubjectResult } from '@/plugins/subject/dto/search-subject.dto'
import { findSubjectsQuery } from '@/plugins/subject/query/find-subjects.query'
import type { CoreTypes } from '@craftyverse/types'
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'

export interface SubjectServiceType {
  createSubject: (body: CoreTypes.subject.CreateSubjectRequest) => Promise<CoreTypes.subject.CreateSubjectReply>
  searchSubject: (params: CoreTypes.subject.SearchSubjectQueryString) => Promise<CoreTypes.subject.SearchSubjectReply>
}

export const createSubjectService = (logger: FastifyBaseLogger): SubjectServiceType => {
  const createSubject: SubjectServiceType['createSubject'] = async (body) => {
    try {
      const subject = subjectRepository.create(body)
      const response = await subjectRepository.save(subject)
      const persistedSubject = await subjectRepository.findOneOrFail({
        where: { id: response.id },
        relations: {
          owningFaculty: { institution: { location: true }, createdBy: true },
          createdBy: true,
        },
      })

      return transformSubject(persistedSubject)
    } catch (error) {
      return throwPostgresHttpError(error, logger)
    }
  }

  const searchSubject: SubjectServiceType['searchSubject'] = async (params) => {
    if (!params) {
      const message = 'no query params provided'
      logger.error({ message })
      throw createHttpError.BadRequest(message)
    }
    try {
      const { entities: subjects, raw } = await findSubjectsQuery(params)
      const { page = 1, pageSize = 20 } = params
      const totals = raw[0]!
      const total = Number(totals.matching_total)
      const byType: Record<string, number> = {}
      const byProcessingStatus: Record<string, number> = {}

      for (const resource of totals.overall_resource_counts) {
        const count = Number(resource.total)
        const type = resource.type
        const status = resource.processing_status

        byType[type] = (byType[type] ?? 0) + count
        byProcessingStatus[status] = (byProcessingStatus[status] ?? 0) + count
      }

      const result: SearchSubjectResult = {
        subjects,
        raw: raw.filter((row) => row.count_subject_id !== null),
        overallSummary: {
          total: Number(totals.overall_subject_total),
          collectionTotal: Number(totals.overall_collection_total),
          byType,
          byProcessingStatus,
        },
        pagination: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) },
      }
      return transformSearchSubjectReply(result)
    } catch (error) {
      return throwPostgresHttpError(error, logger)
    }
  }

  return {
    createSubject,
    searchSubject,
  }
}
