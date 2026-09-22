import { transformInstitution } from '@/dto/institution-response'
import { throwPostgresHttpError } from '@/errors/postgres-error'
import { institutionRepository } from '@/models/repositories'
import { INSTITUTION_CONSTRAINT_MAP } from '@/plugins/institution/service/institution-database.errors'
import { CommonTypes, CoreTypes } from '@craftyverse/types'
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'

export interface InstitutionServiceType {
  /**
   * Creates and persists an institution associated with an existing location.
   *
   * @param params - Institution details to persist.
   * @param params.name - Display name of the institution.
   * @param params.type - Category of institution, such as a school or university.
   * @param params.locationId - Identifier of the location associated with the institution.
   * @param params.website - Public website URL, when available.
   * @param params.domain - Institution-owned domain, when available.
   * @param params.logoAssetId - Identifier of the institution's logo asset, when available.
   * @param params.brandImageAssetId - Identifier of the institution's brand image asset, when available.
   * @param params.primaryBrandColor - Primary brand colour value, when available.
   * @param params.secondaryBrandColor - Secondary brand colour value, when available.
   * @param params.status - Current lifecycle status of the institution.
   * @returns The persisted institution, including its location and transformed timestamp values.
   * @throws HttpError when PostgreSQL reports a recognised validation, relationship, uniqueness, or
   *   availability error. Unrecognised database and application errors are propagated unchanged.
   */
  createInstitution: (params: {
    name: string
    type: CommonTypes.InstitutionType
    locationId: string
    website?: string
    domain?: string
    logoAssetId?: string
    brandImageAssetId?: string
    primaryBrandColor?: string
    secondaryBrandColor?: string
    status: string
  }) => Promise<CommonTypes.Institution>

  /**
   * Retrieves an institution by its identifier.
   *
   * @param params - Parameters identifying the institution to retrieve.
   * @param params.institutionId - Identifier of the institution to retrieve.
   * @returns The institution, including its location and timestamp values.
   * @throws NotFound when no institution exists for the supplied identifier.
   */
  retrieveInstitution: (params: CoreTypes.institution.RetrieveInstitutionParam) => Promise<CommonTypes.Institution>

  /**
   * Lists institutions, excluding soft-deleted records, ordered by name and then ID ascending.
   *
   * @param query - Validated pagination options; an empty object uses the defaults.
   * @param query.page - One-based page number. Defaults to 1.
   * @param query.pageSize - Number of institutions per page. Defaults to 20.
   * @returns Institutions with locations and serialized timestamps, plus pagination metadata.
   *   The total counts all matching records, including those outside the requested page.
   *   An empty database returns an empty data array and zero total pages.
   * @throws HttpError when PostgreSQL reports a recognised error. Unrecognised database
   *   and application errors are propagated unchanged.
   */
  listInstitution: (
    query: CoreTypes.institution.ListInstitutionQueryString,
  ) => Promise<CoreTypes.institution.ListInstitutionResponse>

  updateInstitution: (args: {
    param: CoreTypes.institution.UpdateInstitutionParam
    request: CoreTypes.institution.UpdateInstitutionRequest
  }) => Promise<CoreTypes.institution.UpdateInstitutionReply>
}

/**
 * Builds the institution service backed by the configured institution repository.
 *
 * @param logger - Logger used to record recognised database conflicts before they are returned as HTTP errors.
 * @returns Service methods for creating, retrieving, and listing institutions.
 */
export const createInstitutionService = (logger: FastifyBaseLogger): InstitutionServiceType => {
  const createInstitution: InstitutionServiceType['createInstitution'] = async ({
    name,
    type,
    locationId,
    website,
    domain,
    logoAssetId,
    brandImageAssetId,
    primaryBrandColor,
    secondaryBrandColor,
    status,
  }): Promise<CommonTypes.Institution> => {
    const body = {
      name,
      type,
      locationId,
      ...(website !== undefined && { website }),
      ...(domain !== undefined && { domain }),
      ...(logoAssetId !== undefined && { logoAssetId }),
      ...(brandImageAssetId !== undefined && { brandImageAssetId }),
      ...(primaryBrandColor !== undefined && { primaryBrandColor }),
      ...(secondaryBrandColor !== undefined && { secondaryBrandColor }),
      status,
    }

    try {
      const institution = institutionRepository.create({ ...body, status: 'draft' })
      const response = await institutionRepository.save(institution)
      const persistedInstitution = await institutionRepository.findOneOrFail({
        where: { id: response.id },
        relations: { location: true },
      })

      return transformInstitution(persistedInstitution)
    } catch (error) {
      return throwPostgresHttpError(error, logger, INSTITUTION_CONSTRAINT_MAP)
    }
  }

  const retrieveInstitution: InstitutionServiceType['retrieveInstitution'] = async (
    params: CoreTypes.institution.RetrieveInstitutionParam,
  ): Promise<CommonTypes.Institution> => {
    const institution = await institutionRepository.findOne({
      where: { id: params.institutionId },
      relations: { location: true },
    })

    if (!institution) {
      throw createHttpError.NotFound('no institution found')
    }

    return transformInstitution(institution)
  }

  const listInstitution: InstitutionServiceType['listInstitution'] = async (
    query: CoreTypes.institution.ListInstitutionQueryString,
  ): Promise<CoreTypes.institution.ListInstitutionResponse> => {
    const page = query.page ?? 1
    const pageSize = query.pageSize ?? 20

    try {
      const query = institutionRepository
        .createQueryBuilder('institution')
        .leftJoinAndSelect('institution.location', 'location')
        .addSelect(
          (subQuery) =>
            subQuery
              .select('COUNT(*)::int')
              .from('FacultyEntity', 'faculty')
              .where('faculty.institutionId = institution.id')
              .andWhere('faculty.deletedAt IS NULL'),
          'facultyCount',
        )
        .orderBy('institution.name', 'ASC')
        .addOrderBy('institution.id', 'ASC')
        .take(pageSize)
        .skip((page - 1) * pageSize)

      const { entities: institutions, raw } = await query.getRawAndEntities<{
        institution_id: string
        facultyCount: number
      }>()

      const total = await query.getCount()

      const facultyCounts = new Map(raw.map((row) => [row.institution_id, row.facultyCount]))

      return {
        data: institutions.map((institution) => ({
          ...transformInstitution(institution, facultyCounts.get(institution.id) ?? 0),
        })),
        pagination: {
          total,
          pageSize,
          page,
          totalPages: Math.ceil(total / pageSize),
        },
      }
    } catch (error) {
      return throwPostgresHttpError(error, logger, INSTITUTION_CONSTRAINT_MAP)
    }
  }

  const updateInstitution: InstitutionServiceType['updateInstitution'] = async (args: {
    param: CoreTypes.institution.UpdateInstitutionParam
    request: CoreTypes.institution.UpdateInstitutionRequest
  }): Promise<CoreTypes.institution.UpdateInstitutionReply> => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- Omit identity, relation, and managed timestamps from the update.
    const { id, location, createdAt, updatedAt, deletedAt, ...fields } = args.request

    try {
      const response = await institutionRepository.update(args.param.institutionId, fields)

      if (response.affected === 0) {
        throw createHttpError.NotFound('Institution not found')
      }
      const institution = await institutionRepository.findOneOrFail({
        where: { id: args.param.institutionId },
        relations: { location: true },
      })

      return transformInstitution(institution)
    } catch (error) {
      return throwPostgresHttpError(error, logger, INSTITUTION_CONSTRAINT_MAP)
    }
  }

  return {
    createInstitution,
    retrieveInstitution,
    listInstitution,
    updateInstitution,
  }
}
