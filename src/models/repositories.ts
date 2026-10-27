import { AppDataSource } from '@/db/data-source'
import { CourseSubjectEntity } from '@/models/course-subject.model'
import { CourseEntity } from '@/models/course.model'
import { FacultyEntity } from '@/models/faculty.model'
import { InstitutionMemberEntity } from '@/models/institution-member.model'
import { InstitutionEntity } from '@/models/institution.model'
import { LocationEntity } from '@/models/location.model'
import { ResourceEntity } from '@/models/resource.model'
import { SubjectCollectionEntity } from '@/models/subject-collection.model'
import { SubjectEntity } from '@/models/subject.model'
import { UserEntity } from '@/models/users.model'

export const userRepository = AppDataSource.getRepository<UserEntity>('UserEntity')
export const locationRepository = AppDataSource.getRepository<LocationEntity>('LocationEntity')
export const institutionRepository = AppDataSource.getRepository<InstitutionEntity>('InstitutionEntity')
export const institutionMemberRepository =
  AppDataSource.getRepository<InstitutionMemberEntity>('InstitutionMemberEntity')
export const facultyRepository = AppDataSource.getRepository<FacultyEntity>('FacultyEntity')
export const courseRepository = AppDataSource.getRepository<CourseEntity>('CourseEntity')
export const subjectRepository = AppDataSource.getRepository<SubjectEntity>('SubjectEntity')
export const resourceRepository = AppDataSource.getRepository<ResourceEntity>('ResourceEntity')
export const courseSubjectRepository = AppDataSource.getRepository<CourseSubjectEntity>('CourseSubjectEntity')
export const subjectCollectionRepository =
  AppDataSource.getRepository<SubjectCollectionEntity>('SubjectCollectionEntity')
