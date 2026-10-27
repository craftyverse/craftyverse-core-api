import { CoreTypes } from '@craftyverse/types'
import createHttpError from 'http-errors'
import { Brackets } from 'typeorm'

import {
  facultyRepository,
  resourceRepository,
  subjectCollectionRepository,
  subjectRepository,
} from '@/models/repositories'
import type { SubjectEntity } from '@/models/subject.model'

const buildFilteredSubjectsQuery = (params: CoreTypes.subject.SearchSubjectQueryString) => {
  const { institutionId, facultyId, semester, offeringYear, subjectLecturer, q } = params
  const searchKeyword = q?.trim()

  if (!institutionId && !facultyId) {
    throw createHttpError.BadRequest('Institution ID or Faculty ID is required')
  }

  /**
   * This is the base query that gets all subjects within the
   * specified institution and is not soft deleted.
   */
  const baseQuery = subjectRepository.createQueryBuilder('subject').where('subject.deletedAt is NULL')

  if (institutionId) {
    baseQuery.andWhere('subject.institutionId = :institutionId', { institutionId })
  } else {
    // Embedded in the final SQL statement for faculty-only searches.
    const facultyInstitutionQuery = facultyRepository
      .createQueryBuilder('faculty')
      .select('faculty.institutionId')
      .where('faculty.id = :facultyId', { facultyId })

    baseQuery
      .andWhere(`subject.institutionId = (${facultyInstitutionQuery.getQuery()})`)
      .setParameters(facultyInstitutionQuery.getParameters())
  }

  /**
   * Adding a refinement query that filters by faculty
   */
  if (facultyId) {
    baseQuery.andWhere('subject.owningFacultyId = :facultyId', { facultyId })
  }

  /**
   * Keyword search query that matches:
   *  - name
   *  - code
   *  - abbreviatedName
   *  - description
   */
  if (searchKeyword) {
    // escapes. characters that have special meaning in postgreSQL
    const escapedSearchKeyword = searchKeyword.replace(/[\\%_]/g, '\\$&')

    baseQuery.andWhere(
      new Brackets((search) => {
        search
          .where('subject.name ILIKE :searchKeyword')
          .orWhere('subject.code ILIKE :searchKeyword')
          .orWhere('subject.abbreviatedName ILIKE :searchKeyword')
          .orWhere('subject.description ILIKE :searchKeyword')
      }),
      { searchKeyword: `%${escapedSearchKeyword}%` },
    )
  }

  if (semester || offeringYear || subjectLecturer) {
    baseQuery.andWhere((builder) => {
      const offering = builder
        .subQuery()
        .select('1')
        .from('SubjectOfferingEntity', 'offering')
        .innerJoin('offering.academicPeriod', 'period')
        .where('offering.subjectId = subject.id')
        .andWhere('offering.institutionId = subject.institutionId')
        .andWhere('offering.deletedAt IS NULL')
        .andWhere('period.deletedAt IS NULL')

      if (semester) {
        offering.andWhere('period.name = :semester', { semester })
      }

      if (offeringYear) {
        const year = Number(offeringYear)

        offering.andWhere('period.startsOn >= :startYear AND period.endsOn <= :nextStartYear', {
          startYear: `${year}-01-01T00:00:00Z`,
          nextStartYear: `${year + 1}-01-01T00:00:00Z`,
        })
      }

      if (subjectLecturer) {
        offering
          .innerJoin('offering.staff', 'staff')
          .andWhere('staff.deletedAt IS NULL')
          .andWhere('staff.userId = :subjectLecturer', {
            subjectLecturer,
          })
          .andWhere('staff.role = :staffRole', { staffRole: 'lecturer' })
      }

      return `EXISTS ${offering.getQuery()}`
    })
  }

  return baseQuery
}

export const findSubjectsQuery = async (params: CoreTypes.subject.SearchSubjectQueryString) => {
  const { page = 1, pageSize = 20 } = params
  // Summary scope retains tenant/faculty boundaries and soft-delete checks,
  // but excludes keyword and offering filters.
  const scopedSubjectsQuery = buildFilteredSubjectsQuery({
    ...(params.institutionId !== undefined ? { institutionId: params.institutionId } : {}),
    ...(params.facultyId !== undefined ? { facultyId: params.facultyId } : {}),
  })
    .select('subject.id', 'id')
    .addSelect('subject.institutionId', 'institution_id')
  const matchingSubjectsQuery = buildFilteredSubjectsQuery(params)
    .select('subject.id', 'id')
    .addSelect('subject.name', 'name')
    .addSelect('subject.institutionId', 'institution_id')

  // These builders are composed as CTEs below; none executes a database query.
  const overallResourceCountsQuery = resourceRepository
    .createQueryBuilder('resource')
    .select('resource.resourceType', 'type')
    .addSelect('resource.processingStatus', 'processing_status')
    .addSelect('COUNT(*)', 'total')
    .innerJoin('scoped_subjects', 'scoped_subject', 'scoped_subject.id = resource.subjectId')
    .where('resource.deletedAt IS NULL')
    .groupBy('resource.resourceType')
    .addGroupBy('resource.processingStatus')

  // Count collections across the entire scope, independently of search filters.
  const overallCollectionCountQuery = subjectCollectionRepository
    .createQueryBuilder('collection')
    .select('COUNT(*)')
    .innerJoin('scoped_subjects', 'scoped_subject', 'scoped_subject.id = collection.subjectId')
    .where('collection.institutionId = scoped_subject.institution_id')
    .andWhere('collection.deletedAt IS NULL')

  // An aggregate without GROUP BY always returns one row, even for no matches.
  const searchTotalsQuery = subjectRepository.manager
    .createQueryBuilder()
    .select('COUNT(*)', 'total')
    .addSelect('(SELECT COUNT(*) FROM scoped_subjects)', 'subject_total')
    .addSelect(`(${overallCollectionCountQuery.getQuery()})`, 'collection_total')
    .addSelect(
      `(SELECT COALESCE(jsonb_agg(counts), '[]'::jsonb) FROM overall_resource_counts counts)`,
      'resource_counts',
    )
    .from('matching_subjects', 'matching_subject')

  // query to get paginated subjects
  const subjectPageContentsQuery = subjectRepository.manager
    .createQueryBuilder()
    .select('matching_subject.id', 'id')
    .from('matching_subjects', 'matching_subject')
    .orderBy('matching_subject.name', 'ASC')
    .addOrderBy('matching_subject.id', 'ASC')
    .limit(pageSize)
    .offset((page - 1) * pageSize)

  // Query to get the count of each resource type for each subject
  const subjectResourceTypeCountsQuery = resourceRepository
    .createQueryBuilder('resource')
    .select('resource.subjectId', 'subject_id')
    .addSelect('resource.resourceType', 'resource_type')
    .addSelect('COUNT(*)', 'count')
    .innerJoin('subject_page', 'page_subject', 'page_subject.id = resource.subjectId')
    .where('resource.deletedAt IS NULL')
    .groupBy('resource.subjectId')
    .addGroupBy('resource.resourceType')

  /**
   * Aggregates subjectResourceTypeCountsQuery results into one row per subject.
   *
   * Example:
   * {
   *   "subject_id": "subject-1",
   *   "total": 8,
   *   "by_type": {
   *     "lectures": 3,
   *     "assognment": 5
   *   }
   * }
   */
  const resourceSummaryQuery = subjectRepository.manager
    .createQueryBuilder()
    .select('counts.subject_id', 'subject_id')
    .addSelect('SUM(counts.count)', 'total')
    .addSelect('jsonb_object_agg(counts.resource_type, counts.count)', 'by_type')
    .from('subject_resource_type_counts', 'counts')
    .groupBy('counts.subject_id')

  const subjectResourceStatusCountsQuery = resourceRepository
    .createQueryBuilder('resource')
    .select('resource.subjectId', 'subject_id')
    .addSelect('resource.processingStatus', 'processing_status')
    .addSelect('COUNT(*)', 'count')
    .innerJoin('subject_page', 'page_subject', 'page_subject.id = resource.subjectId')
    .where('resource.deletedAt IS NULL')
    .groupBy('resource.subjectId')
    .addGroupBy('resource.processingStatus')

  const resourceStatusSummaryQuery = subjectRepository.manager
    .createQueryBuilder()
    .select('counts.subject_id', 'subject_id')
    .addSelect('jsonb_object_agg(counts.processing_status, counts.count)', 'by_processing_status')
    .from('subject_resource_status_counts', 'counts')
    .groupBy('counts.subject_id')

  // Query to get the collection count per subject
  const subjectCollectionCountsQuery = subjectCollectionRepository
    .createQueryBuilder('collection')
    .select('collection.subjectId', 'subject_id')
    .addSelect('COUNT(*)', 'total')
    .innerJoin('subject_page', 'page_subject', 'page_subject.id = collection.subjectId')
    .innerJoin('matching_subjects', 'matching_subject', 'matching_subject.id = collection.subjectId')
    .where('collection.institutionId = matching_subject.institution_id')
    .andWhere('collection.deletedAt IS NULL')
    .groupBy('collection.subjectId')

  /**
   * Fetches subjects selected by subject_page with their resource and collection counts.
   *
   * Uses CTEs to calculate resource totals, resource counts by type and processing
   * status, and collection totals. Subjects without matching counts receive 0
   * totals and empty count objects.
   *
   * Returns subject entities alongside raw count fields, ordered by name and ID.
   */
  const resultsQuery = subjectRepository.manager
    .createQueryBuilder()
    .from<SubjectEntity>('search_totals', 'totals')
    .addCommonTableExpression(scopedSubjectsQuery, 'scoped_subjects')
    .addCommonTableExpression(matchingSubjectsQuery, 'matching_subjects')
    .addCommonTableExpression(overallResourceCountsQuery, 'overall_resource_counts')
    .addCommonTableExpression(searchTotalsQuery, 'search_totals')
    .addCommonTableExpression(subjectPageContentsQuery, 'subject_page')
    .addCommonTableExpression(subjectResourceTypeCountsQuery, 'subject_resource_type_counts')
    .addCommonTableExpression(resourceSummaryQuery, 'resource_summary')
    .addCommonTableExpression(subjectResourceStatusCountsQuery, 'subject_resource_status_counts')
    .addCommonTableExpression(resourceStatusSummaryQuery, 'resource_status_summary')
    .addCommonTableExpression(subjectCollectionCountsQuery, 'collection_counts')
    // Start with totals so an empty page still returns its summary.
    .leftJoinAndSelect('subject', 'subject', 'subject.id IN (SELECT id FROM subject_page)')
    .leftJoinAndSelect('subject.createdBy', 'creator')
    .leftJoinAndSelect('subject.owningFaculty', 'faculty')
    .leftJoinAndSelect('faculty.createdBy', 'faculty_creator')
    .leftJoinAndSelect('faculty.institution', 'institution')
    .leftJoinAndSelect('institution.location', 'location')
    .leftJoin('resource_summary', 'resources', 'resources.subject_id = subject.id')
    .leftJoin('resource_status_summary', 'resource_statuses', 'resource_statuses.subject_id = subject.id')
    .leftJoin('collection_counts', 'collections', 'collections.subject_id = subject.id')
    // Keep TypeORM's subject_id selection for entity hydration alongside this raw alias.
    .addSelect('"subject"."id"', 'count_subject_id')
    .addSelect('COALESCE(resources.total, 0)', 'resource_total')
    .addSelect("COALESCE(resources.by_type, '{}'::jsonb)", 'resource_by_type')
    .addSelect("COALESCE(resource_statuses.by_processing_status, '{}'::jsonb)", 'resource_by_processing_status')
    .addSelect('COALESCE(collections.total, 0)', 'collection_total')
    .addSelect('totals.total', 'matching_total')
    .addSelect('totals.subject_total', 'overall_subject_total')
    .addSelect('totals.collection_total', 'overall_collection_total')
    .addSelect('totals.resource_counts', 'overall_resource_counts')
    .orderBy('subject.name', 'ASC')
    .addOrderBy('subject.id', 'ASC')

  // Hydrate SubjectEntity from the joined alias while keeping search_totals as
  // the SQL FROM source. A null subject on an empty page produces no entity.
  resultsQuery.expressionMap.setMainAlias(resultsQuery.expressionMap.findAliasByName('subject'))

  return resultsQuery.getRawAndEntities<{
    count_subject_id: string
    resource_total: string | number
    resource_by_type: Record<string, number>
    resource_by_processing_status: Record<string, number>
    collection_total: string | number
    matching_total: string
    overall_subject_total: string | number
    overall_collection_total: string | number
    overall_resource_counts: { type: string; processing_status: string; total: string | number }[]
  }>()
}
