import type { DatabaseErrorDefinition } from '@/errors/postgres-error'

export const FACULTY_CONSTRAINT_MAP = {
  UQ_faculty_active_institution_name: {
    statusCode: 409,
    code: 'FACULTY_NAME_CONFLICT',
    message: 'A faculty with this name already exists at this institution',
  },
  UQ_faculty_id_institution_id: {
    statusCode: 409,
    code: 'FACULTY_ID_INSTITUTION_CONFLICT',
    message: 'A faculty with this ID already exists at this institution',
  },
  // PostgreSQL assigns these names to the unnamed constraints in the faculty migration.
  faculty_pkey: {
    statusCode: 409,
    code: 'FACULTY_ID_CONFLICT',
    message: 'A faculty with this ID already exists',
  },
  faculty_institution_id_fkey: {
    statusCode: 409,
    code: 'FACULTY_INSTITUTION_CONFLICT',
    message: 'The related institution does not exist or is still referenced by a faculty',
  },
  faculty_created_by_fkey: {
    statusCode: 409,
    code: 'FACULTY_CREATOR_CONFLICT',
    message: 'The related creator does not exist or is still referenced by a faculty',
  },
} as const satisfies Readonly<Record<string, DatabaseErrorDefinition>>
