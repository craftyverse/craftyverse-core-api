import { transformSubject } from '@/dto/subject-response'
import { throwPostgresHttpError } from '@/errors/postgres-error'
import { subjectRepository } from '@/models/repositories'
import { transformRetrieveSubjectReply } from '@/plugins/subject/dto/retrieve-subject.dto'
import { transformSearchSubjectReply, type SearchSubjectResult } from '@/plugins/subject/dto/search-subject.dto'
import { findSubjectsQuery } from '@/plugins/subject/query/find-subjects.query'
import { buildSubjectRetrievealQuery } from '@/plugins/subject/query/retrieve-subject.query'
import type { CoreTypes } from '@craftyverse/types'
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'

/** Operations for creating subjects and searching subjects with resource and collection summaries. */
export interface SubjectServiceType {
  /**
   * Persists a subject and reloads its relations for the response.
   *
   * @param body - Subject details to persist, including its institution, owning faculty, and creator identifiers.
   * @returns The persisted subject with its creator, owning faculty, faculty creator,
   *   institution, location, and serialized timestamps.
   * @throws HttpError when PostgreSQL reports a recognised validation, relationship, uniqueness,
   *   or availability error. Unrecognised database and application errors are propagated unchanged.
   */
  createSubject: (body: CoreTypes.subject.CreateSubjectRequest) => Promise<CoreTypes.subject.CreateSubjectReply>

  /**
   * Searches non-deleted subjects, ordered by name and then ID ascending.
   *
   * @param params - Validated search filters and pagination options. An institution or faculty ID is required.
   * @param params.institutionId - Institution to search within; inferred from the faculty when omitted.
   * @param params.facultyId - Optional owning faculty filter.
   * @param params.q - Optional case-insensitive keyword matched against name, code, abbreviated name, and description.
   * @param params.semester - Optional academic period name matched through a non-deleted offering.
   * @param params.offeringYear - Optional year containing the offering's academic period.
   * @param params.subjectLecturer - Optional lecturer user ID matched through the offering's active staff records.
   * @param params.page - One-based page number. Defaults to 1.
   * @param params.pageSize - Number of subjects per page. Defaults to 20.
   * @returns Subjects with relations, resource summaries, collection counts, and pagination metadata.
   *   Pagination totals reflect all matching subjects. The overall summary covers the institution/faculty
   *   scope independently of keyword and offering filters, and is returned even when the page is empty.
   * @throws BadRequest when params are missing or neither an institution nor a faculty ID is supplied.
   * @throws HttpError when PostgreSQL reports a recognised error. Unrecognised database
   *   and application errors are propagated unchanged.
   */
  searchSubject: (params: CoreTypes.subject.SearchSubjectQueryString) => Promise<CoreTypes.subject.SearchSubjectReply>

  retrieveSubject: (params: CoreTypes.subject.RetrieveSubjectParam) => Promise<CoreTypes.subject.RetireveSubjectReply>
}

/**
 * Builds the subject service backed by the configured subject repository and search query.
 *
 * @param logger - Logger used for missing search parameters and recognised PostgreSQL errors.
 * @returns Service methods for creating and searching subjects.
 */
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

  const retrieveSubject: SubjectServiceType['retrieveSubject'] = async (params) => {
    try {
      const subjectResponse = await buildSubjectRetrievealQuery(params).getOne()

      if (!subjectResponse) {
        const message = 'No subjects found'
        logger.error({ message })
        throw createHttpError.NotFound(message)
      }

      return transformRetrieveSubjectReply(subjectResponse)
    } catch (error) {
      return throwPostgresHttpError(error, logger)
    }
  }

  return {
    createSubject,
    searchSubject,
    retrieveSubject,
  }
}
