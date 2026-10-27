import { transformSubject } from '@/dto/subject-response'
import type { SubjectEntity } from '@/models/subject.model'
import type { CoreTypes } from '@craftyverse/types'
import createHttpError from 'http-errors'

export interface SubjectSearchCounts {
  count_subject_id: string
  resource_total: string | number
  resource_by_type: Record<string, number>
  resource_by_processing_status: Record<string, number>
  collection_total: string | number
}

export interface SearchSubjectResult {
  subjects: SubjectEntity[]
  raw: SubjectSearchCounts[]
  overallSummary: CoreTypes.subject.SearchSubjectReply['overallSummary']
  pagination: CoreTypes.subject.SearchSubjectReply['pagination']
}

export const transformSearchSubjectReply = (result: SearchSubjectResult): CoreTypes.subject.SearchSubjectReply => {
  const countsBySubject = new Map(result.raw.map((counts) => [counts.count_subject_id, counts]))

  return {
    overallSummary: result.overallSummary,
    data: result.subjects.map((subject) => {
      const counts = countsBySubject.get(subject.id)
      if (!counts) {
        throw createHttpError.InternalServerError('Subject search counts could not be loaded')
      }

      return {
        subject: transformSubject(subject),
        resourceSummary: {
          total: Number(counts.resource_total),
          byType: counts.resource_by_type,
          byProcessingStatus: counts.resource_by_processing_status,
        },
        collectionCount: Number(counts.collection_total),
      }
    }),
    pagination: result.pagination,
  }
}
