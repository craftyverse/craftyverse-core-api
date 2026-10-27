import { transformFaculty } from '@/dto/faculty-response'
import { transformUserReply } from '@/dto/user-response'
import type { SubjectEntity } from '@/models/subject.model'
import { CommonTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import createHttpError from 'http-errors'

export const transformSubject = (subject: SubjectEntity): CommonTypes.Subject => {
  if (!subject.owningFaculty) {
    throw createHttpError.InternalServerError('Subject owning faculty could not be loaded')
  }
  const { type, status } = subject
  if (!Value.Check(CommonTypes.SubjectTypeSchema, type)) {
    throw createHttpError.InternalServerError(`Subject has an invalid type: ${type}`)
  }
  if (!Value.Check(CommonTypes.SubjectStatusSchema, status)) {
    throw createHttpError.InternalServerError(`Subject has an invalid status: ${status}`)
  }

  return {
    id: subject.id,
    owningFaculty: transformFaculty(subject.owningFaculty),
    createdBy: transformUserReply(subject.createdBy),
    type,
    name: subject.name,
    code: subject.code,
    ...(subject.abbreviatedName != null && { abbreviatedName: subject.abbreviatedName }),
    ...(subject.description != null && { description: subject.description }),
    ...(subject.themeColor != null && { themeColor: subject.themeColor }),
    ...(subject.brandImageAssetId != null && { brandImageAssetId: subject.brandImageAssetId }),
    status,
    creationInfo: {
      createdAt: subject.createdAt.toISOString(),
      updatedAt: subject.updatedAt.toISOString(),
      deletedAt: subject.deletedAt?.toISOString() ?? null,
    },
  }
}
