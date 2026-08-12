import { transformLocation } from '@/dto/location-response'
import { locationRepository } from '@/models/repositories'
import { CommonTypes } from '@craftyverse/types'
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'

export type LocationServiceType = {
  /**
   * Creates and persists a location.
   *
   * @param params - Location details to persist.
   * @param params.addressLine1 - Primary street address, when available.
   * @param params.addressLine2 - Additional address details, when available.
   * @param params.city - City or locality of the location.
   * @param params.state - State, province, or region of the location.
   * @param params.country - Country of the location.
   * @param params.timezone - Time zone associated with the location.
   * @returns The persisted location transformed for the service response.
   * @throws BadRequest when the location cannot be persisted.
   */
  createLocation: (params: {
    addressLine1?: string
    addressLine2?: string
    city: string
    state: string
    country: string
    timezone: string
  }) => Promise<CommonTypes.Location>

  /**
   * Retrieves a location by its identifier.
   *
   * @param locationId - Identifier of the location to retrieve.
   * @returns The matching location transformed for the service response.
   * @throws NotFound when no location exists for the supplied identifier.
   */
  getLocation: (locationId: string) => Promise<CommonTypes.Location>
}

/**
 * Builds the location service backed by the configured location repository.
 *
 * @param logger - Logger used to record location persistence and lookup failures.
 * @returns Service methods for creating and retrieving locations.
 */
export const createLocationService = (logger: FastifyBaseLogger): LocationServiceType => {
  const createLocation: LocationServiceType['createLocation'] = async ({
    addressLine1,
    addressLine2,
    city,
    state,
    country,
    timezone,
  }): Promise<CommonTypes.Location> => {
    const body = {
      ...(addressLine1 !== undefined && { addressLine1 }),
      ...(addressLine2 !== undefined && { addressLine2 }),
      city,
      state,
      country,
      timezone,
    }
    const location = locationRepository.create(body)
    const response = await locationRepository.save(location)

    if (!response) {
      const message = 'saving the location was unsuccessful'
      logger.error({ message, input: body })
      throw createHttpError.BadRequest(message)
    }

    return transformLocation(response)
  }

  const getLocation: LocationServiceType['getLocation'] = async (locationId: string): Promise<CommonTypes.Location> => {
    const existingLocation = await locationRepository.findOne({ where: { id: locationId } })

    if (!existingLocation) {
      const message = 'no location found'
      logger.error({ message })
      throw createHttpError.NotFound(message)
    }

    return transformLocation(existingLocation)
  }

  return {
    createLocation,
    getLocation,
  }
}
