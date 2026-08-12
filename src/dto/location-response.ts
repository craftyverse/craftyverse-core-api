import { LocationEntity } from '@/models/location.model'
import { CommonTypes } from '@craftyverse/types'

export const transformLocation = (location: LocationEntity): CommonTypes.Location => {
  return {
    id: location.id,
    ...(location.addressLine1 !== undefined && { addressLine1: location.addressLine1 }),
    ...(location.addressLine2 !== undefined && { addressLine2: location.addressLine2 }),
    city: location.city,
    state: location.state,
    country: location.country,
    timezone: location.timezone,
    createdAt: location.createdAt.toISOString(),
    updatedAt: location.updatedAt.toISOString(),
    deletedAt: location.deletedAt?.toISOString() ?? null,
  }
}
