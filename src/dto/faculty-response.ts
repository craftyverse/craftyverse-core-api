import { transformInstitution } from '@/dto/institution-response'
import { transformUserReply } from '@/dto/user-response'
import type { FacultyEntity } from '@/models/faculty.model'
import type { CommonTypes } from '@craftyverse/types'
import createHttpError from 'http-errors'

export const transformFaculty = (faculty: FacultyEntity): CommonTypes.Faculty => {
  const { status } = faculty

  if (
    status !== 'draft' &&
    status !== 'approved' &&
    status !== 'rejected' &&
    status !== 'cancelled' &&
    status !== 'pending_review' &&
    status !== 'active'
  ) {
    throw createHttpError.InternalServerError('Faculty has an invalid status')
  }

  return {
    id: faculty.id,
    name: faculty.name,
    type: faculty.type,
    code: faculty.code,
    ...(faculty.description != null && { description: faculty.description }),
    status,
    institution: transformInstitution(faculty.institution),
    createdBy: transformUserReply(faculty.createdBy),
    createdAt: faculty.createdAt.toISOString(),
    updatedAt: faculty.updatedAt.toISOString(),
    deletedAt: faculty.deletedAt?.toISOString() ?? null,
  }
}
