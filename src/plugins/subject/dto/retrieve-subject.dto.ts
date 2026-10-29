import { transformInstitution } from '@/dto/institution-response'
import { transformSubject } from '@/dto/subject-response'
import { transformUserReply } from '@/dto/user-response'
import type { ResourceEntity } from '@/models/resource.model'
import type { SubjectOfferingEntity } from '@/models/subject-offering.model'
import type { SubjectEntity } from '@/models/subject.model'
import type { TimestampEntity } from '@/models/timestamp.model'
import type { CommonTypes, CoreTypes } from '@craftyverse/types'

const transformTimestamps = (entity: TimestampEntity) => ({
  createdAt: entity.createdAt.toISOString(),
  updatedAt: entity.updatedAt.toISOString(),
  deletedAt: entity.deletedAt?.toISOString() ?? null,
})

const transformOffering = (offering: SubjectOfferingEntity): CommonTypes.SubjectOffering => ({
  id: offering.id,
  institutionId: offering.institutionId,
  subjectId: offering.subjectId,
  academicPeriodId: offering.academicPeriodId,
  code: offering.code,
  status: offering.status,
  TimestampSchema: transformTimestamps(offering),
  ...(offering.institution && { institution: transformInstitution(offering.institution) }),
  ...(offering.academicPeriod && {
    academicPeriod: {
      id: offering.academicPeriod.id,
      institutionId: offering.academicPeriod.institutionId,
      name: offering.academicPeriod.name,
      startsOn: offering.academicPeriod.startsOn?.toISOString() ?? null,
      endsOn: offering.academicPeriod.endsOn?.toISOString() ?? null,
      TimestampSchema: transformTimestamps(offering.academicPeriod),
    },
  }),
  ...(offering.staff !== undefined && {
    staff: offering.staff.map((staff) => transformUserReply(staff.user)),
  }),
})

const transformResource = (resource: ResourceEntity): CommonTypes.Resource => ({
  id: resource.id,
  subjectId: resource.subjectId,
  ownerUserId: resource.ownerUserId,
  title: resource.title,
  ...(resource.description != null && { description: resource.description }),
  resourceType: resource.resourceType,
  visibility: resource.visibility,
  status: resource.status,
  ...(resource.storageKey != null && { storageKey: resource.storageKey }),
  ...(resource.originalFilename != null && { originalFilename: resource.originalFilename }),
  ...(resource.mimeType != null && { mimeType: resource.mimeType }),
  ...(resource.sizeBytes != null && { sizeBytes: resource.sizeBytes }),
  ...(resource.sourceUrl != null && { sourceUrl: resource.sourceUrl }),
  ...(resource.contentHash != null && { contentHash: resource.contentHash }),
  processingStatus: resource.processingStatus,
  processingGeneration: resource.processingGeneration,
  ...(resource.processedAt != null && { processedAt: resource.processedAt.toISOString() }),
  ...(resource.metadata != null && { metadata: resource.metadata }),
  ...(resource.ownerUser && { ownerUser: transformUserReply(resource.ownerUser) }),
  TimestampSchema: transformTimestamps(resource),
})

const mostRecent = <T extends TimestampEntity & { id: string }>(entities: T[]): T[] =>
  [...entities].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id)).slice(0, 10)

/** Serializes a subject overview, limiting loaded collections to the ten most recently created records. */
export const transformRetrieveSubjectReply = (subject: SubjectEntity): CoreTypes.subject.RetireveSubjectReply => ({
  subject: transformSubject(subject),
  ...(subject.offerings !== undefined && {
    recentOfferings: mostRecent(subject.offerings).map(transformOffering),
  }),
  ...(subject.resources !== undefined && {
    sharedResources: mostRecent(subject.resources.filter((resource) => resource.subjectOfferingId == null)).map(
      transformResource,
    ),
  }),
})
