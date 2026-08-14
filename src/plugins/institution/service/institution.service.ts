import { transformInstitution } from '@/dto/institution-response'
import { resolvePostgresError } from '@/errors/postgres-error'
import type { InstitutionEntity } from '@/models/institution.model'
import { institutionRepository } from '@/models/repositories'
import { CommonTypes } from '@craftyverse/types'
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'
import { QueryFailedError } from 'typeorm'

export type InstitutionServiceType = {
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

  listInstitution: (params: { page: number; pageSize: number }) => Promise<{
    data: InstitutionEntity[]
    pagination: CommonTypes.Pagination
  }>
}

/**
 * Builds the institution service backed by the configured institution repository.
 *
 * @param logger - Logger used to record recognised database conflicts before they are returned as HTTP errors.
 * @returns Service methods for creating institutions.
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
      const institution = institutionRepository.create(body)
      const response = await institutionRepository.save(institution)
      const persistedInstitution = await institutionRepository.findOneOrFail({
        where: { id: response.id },
        relations: { location: true },
      })

      return transformInstitution(persistedInstitution)
    } catch (error) {
      if (!(error instanceof QueryFailedError)) {
        throw error
      }

      const dbError = error.driverError as { code?: string; constraint?: string }
      const databaseError = resolvePostgresError(dbError)

      if (!databaseError) {
        throw error
      }

      logger.warn({
        message: databaseError.message,
        code: databaseError.code,
      })

      throw createHttpError(databaseError.statusCode, databaseError.message, {
        code: databaseError.code,
        cause: error,
      })
    }
  }

  const listInstitution: InstitutionServiceType['listInstitution'] = async ({ page, pageSize }) => {
    const [institutions, total] = await institutionRepository.findAndCount({
      relations: {
        location: true,
      },
      order: {
        createdAt: 'DESC',
        id: 'DESC',
      },
      skip: (page - 1) * pageSize,
      take: pageSize,
    })

    return {
      data: institutions,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    }
  }

  return {
    createInstitution,
    listInstitution,
  }
}
