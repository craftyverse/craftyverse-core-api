import { subjectRepository } from '@/models/repositories'
import type { CoreTypes } from '@craftyverse/types'

export const buildSubjectRetrievealQuery = (params: CoreTypes.subject.RetrieveSubjectParam) => {
  const { subjectId } = params

  const subject = subjectRepository
    .createQueryBuilder('subject')
    .where('subject.id = :subjectId', { subjectId })
    .leftJoinAndSelect('subject.createdBy', 'creator')
    .leftJoinAndSelect('subject.owningFaculty', 'faculty')
    .leftJoinAndSelect('faculty.createdBy', 'facultyCreator')
    .leftJoinAndSelect('faculty.institution', 'institution')
    .leftJoinAndSelect('institution.location', 'location')
    .leftJoinAndSelect('subject.offerings', 'offering')
    .leftJoinAndSelect('offering.academicPeriod', 'academicPeriod')
    .leftJoinAndSelect('subject.resources', 'resource', 'resource.subjectOfferingId IS NULL')

  return subject
}
