import { InstitutionEntity } from '@/models/institution.model'
import { CommonTypes } from '@craftyverse/types'

import { transformLocation } from './location-response'

export const transformInstitution = (
  institution: InstitutionEntity,
  facultyCount?: number | undefined,
): CommonTypes.Institution & { facultyCount: number } => {
  return {
    id: institution.id,
    name: institution.name,
    type: institution.type,
    facultyCount: facultyCount ?? 0,
    location: transformLocation(institution.location),
    ...(institution.website != undefined && { website: institution.website }),
    ...(institution.domain != undefined && { domain: institution.domain }),
    ...(institution.logoAssetId != undefined && { logoAssetId: institution.logoAssetId }),
    ...(institution.brandImageAssetId != undefined && { brandImageAssetId: institution.brandImageAssetId }),
    ...(institution.primaryBrandColor != undefined && { primaryBrandColor: institution.primaryBrandColor }),
    ...(institution.secondaryBrandColor != undefined && { secondaryBrandColor: institution.secondaryBrandColor }),
    status: institution.status,
    createdAt: institution.createdAt.toISOString(),
    updatedAt: institution.updatedAt.toISOString(),
    deletedAt: institution.deletedAt?.toISOString() ?? null,
  }
}
