import type { FacultyEntity } from '@/models/faculty.model'
import type { InstitutionEntity } from '@/models/institution.model'
import type { LocationEntity } from '@/models/location.model'
import {
  facultyRepository,
  institutionRepository,
  locationRepository,
  subjectRepository,
  userRepository,
} from '@/models/repositories'
import type { TimestampEntity } from '@/models/timestamp.model'
import type { UserEntity } from '@/models/users.model'
import type { CommonTypes } from '@craftyverse/types'
import type { EntityMetadata } from 'typeorm'

/**
 * builds a SQL expression that returns a joined record as a JSON object
 * @param metadata
 * @param alias
 * @returns
 */
const relationJson = (metadata: EntityMetadata, alias: string) => {
  const fields = metadata.columns
    .map(({ propertyName, propertyPath }) => `'${propertyName}', ${alias}.${propertyPath}`)
    .join(', ')

  return `CASE WHEN ${alias}.id IS NULL THEN NULL ELSE jsonb_build_object(${fields}) END`
}

// PostgreSQL JSON timestamps are strings, and left-joined relations may be absent.
type JsonRow<T> = Omit<T, keyof TimestampEntity> & Pick<CommonTypes.Faculty, keyof TimestampEntity>

export type FacultyListItem = JsonRow<Omit<FacultyEntity, 'institution' | 'createdBy'>> & {
  institution: JsonRow<Omit<InstitutionEntity, 'location'>> | null
  location: JsonRow<LocationEntity> | null
  createdBy: JsonRow<UserEntity> | null
  subjectCount: number
  resourceCount: number
}

export const queryFacultyListWithCounts = async (args: { institutionId: string; page: number; pageSize: number }) => {
  /**
   * This counts the tolal faculties that is associated with a institution
   */
  const totalFacultyCount = facultyRepository
    .createQueryBuilder('faculty')
    .where('faculty.institutionId = :institutionId', { institutionId: args.institutionId })
    .select('COUNT(*)', 'total')

  /**
   * This subquery returns all subjects that is associated with a faculty.
   * constraints:
   *  1. does not count subjects that has a "deletedAt" populated
   */
  const subjectsQuery = subjectRepository
    .createQueryBuilder('subject')
    .innerJoin('subject.courseSubjects', 'membership')
    .innerJoin('membership.course', 'course')
    .where('course.facultyId = faculty.id')
    .andWhere('course.institutionId = faculty.institutionId')
    .andWhere('course.deletedAt IS NULL')

  /**
   * Counts the number of resources associated with a faculty
   */
  const resourceCountQuery = subjectsQuery
    .clone()
    .innerJoin('resource', 'resource', 'resource.subject_id = subject.id AND resource.deleted_at IS NULL')
    .select('COUNT(DISTINCT resource.id)')

  /**
   * Counts the number of subjects associated with a faculty
   */
  const subjectCountQuery = subjectsQuery.clone().select('COUNT(DISTINCT subject.id)')

  /**
   * returns the detailed information of the faculty associated with the institution.
   * This also includes the subject and resource counts
   */
  const pageQuery = totalFacultyCount
    .clone()
    .select([])
    .leftJoin('faculty.institution', 'institution')
    .leftJoin('institution.location', 'location')
    .leftJoin('faculty.createdBy', 'creator')
    .addSelect(relationJson(institutionRepository.metadata, 'institution'), 'institution')
    .addSelect(relationJson(locationRepository.metadata, 'location'), 'location')
    .addSelect(relationJson(userRepository.metadata, 'creator'), 'createdBy')
    .addSelect(`(${subjectCountQuery.getQuery()})`, 'subjectCount')
    .addSelect(`(${resourceCountQuery.getQuery()})`, 'resourceCount')
    .orderBy('faculty.name', 'ASC')
    .addOrderBy('faculty.id', 'ASC')
    .limit(args.pageSize)
    .offset((args.page - 1) * args.pageSize)

  // Explicit aliases preserve entity field names in the aggregated JSON.
  for (const column of facultyRepository.metadata.columns) {
    pageQuery.addSelect(`faculty.${column.propertyPath}`, column.propertyName)
  }

  /**
   * Query execution
   */
  const result = await facultyRepository.manager
    .createQueryBuilder()
    .select('totals.total', 'total')
    .addSelect(
      `COALESCE(
      jsonb_agg(to_jsonb(page) ORDER BY page.name, page.id)
        FILTER (WHERE page.id IS NOT NULL),
      '[]'::jsonb
    )`,
      'data',
    )
    .from(`(${totalFacultyCount.getQuery()})`, 'totals')
    .leftJoin(`(${pageQuery.getQuery()})`, 'page', 'TRUE')
    .setParameters({
      ...totalFacultyCount.getParameters(),
      ...pageQuery.getParameters(),
    })
    .groupBy('totals.total')
    .getRawOne<{
      total: string
      data: FacultyListItem[]
    }>()

  if (!result) {
    throw new Error('Faculty list query returned no result')
  }

  const total = Number(result.total)

  return {
    data: result.data,
    pagination: {
      total,
      page: args.page,
      pageSize: args.pageSize,
      totalPages: Math.ceil(total / args.pageSize),
    },
  }
}
