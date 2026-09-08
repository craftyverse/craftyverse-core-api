import type { DatabaseErrorDefinition } from '@/errors/postgres-error'

export const INSTITUTION_CONSTRAINT_MAP = {
  UQ_institution_active_location_name: {
    statusCode: 409,
    code: 'INSTITUTION_NAME_CONFLICT',
    message: 'An institution with this name already exists at this location',
  },
  UQ_institution_active_domain: {
    statusCode: 409,
    code: 'INSTITUTION_DOMAIN_CONFLICT',
    message: 'An institution with this domain already exists',
  },
} as const satisfies Readonly<Record<string, DatabaseErrorDefinition>>
