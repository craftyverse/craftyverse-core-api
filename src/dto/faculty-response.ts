import { transformInstitution } from '@/dto/institution-response'
import { transformUserReply } from '@/dto/user-response'
import type { FacultyEntity } from '@/models/faculty.model'
import type { CommonTypes } from '@craftyverse/types'

export const transformFaculty = (faculty: FacultyEntity): CommonTypes.Faculty => {
  return {
    id: faculty.id,
    name: faculty.name,
    type: faculty.type,
    code: faculty.code,
    ...(faculty.description != null && { description: faculty.description }),
    status: faculty.status,
    institution: transformInstitution(faculty.institution),
    createdBy: transformUserReply(faculty.createdBy),
    createdAt: faculty.createdAt.toISOString(),
    updatedAt: faculty.updatedAt.toISOString(),
    deletedAt: faculty.deletedAt?.toISOString() ?? null,
  }
}
