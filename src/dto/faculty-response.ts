import { transformInstitution } from '@/dto/institution-response'
import { transformUserReply } from '@/dto/user-response'
import type { FacultyEntity } from '@/models/faculty.model'
import type { FacultyListItem } from '@/plugins/faculty/queries/list-faculty-query/list-faculty.query'
import type { CommonTypes, CoreTypes } from '@craftyverse/types'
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
    ...(faculty.iconKey != null && { iconKey: faculty.iconKey }),
    ...(faculty.colorKey != null && { colorKey: faculty.colorKey }),
    createdBy: transformUserReply(faculty.createdBy),
    createdAt: faculty.createdAt.toISOString(),
    updatedAt: faculty.updatedAt.toISOString(),
    deletedAt: faculty.deletedAt?.toISOString() ?? null,
  }
}

// Normalize JSON timestamps at the response boundary, without creating ORM entities.
const transformJsonTimestamps = <T extends { createdAt: string; updatedAt: string; deletedAt: string | null }>(
  row: T,
) => {
  const { createdAt, updatedAt, deletedAt, ...fields } = row
  return {
    ...fields,
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt),
    ...(deletedAt !== null && { deletedAt: new Date(deletedAt) }),
  }
}

export const transformFacultyListItem = (row: FacultyListItem): CoreTypes.faculty.ListFacultyItem => {
  if (!row.institution || !row.location || !row.createdBy) {
    throw createHttpError.InternalServerError('Faculty relations could not be loaded')
  }

  return {
    ...transformFaculty({
      ...transformJsonTimestamps(row),
      institution: {
        ...transformJsonTimestamps(row.institution),
        location: transformJsonTimestamps(row.location),
      },
      createdBy: transformJsonTimestamps(row.createdBy),
    }),
    subjectCount: row.subjectCount,
    resourceCount: row.resourceCount,
  }
}
