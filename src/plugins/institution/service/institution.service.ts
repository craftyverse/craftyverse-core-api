import { transformInstitution } from '@/dto/institution-response'
import { resolvePostgresError } from '@/errors/postgres-error'
import { institutionRepository } from '@/models/repositories'
import { CommonTypes } from '@craftyverse/types'
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'
import { QueryFailedError } from 'typeorm'

export type InstitutionServiceType = {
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
}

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

  return {
    createInstitution,
  }
}
