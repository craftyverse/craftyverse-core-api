export type DatabaseErrorDefinition = {
  statusCode: number
  code: string
  message: string
}

type PostgresDriverError = {
  code?: string
  constraint?: string
}

export const POSTGRES_ERROR_MAP: Readonly<Record<string, DatabaseErrorDefinition>> = {
  '23502': {
    statusCode: 400,
    code: 'REQUIRED_VALUE_MISSING',
    message: 'A required value is missing',
  },
  '23503': {
    statusCode: 409,
    code: 'FOREIGN_KEY_CONFLICT',
    message: 'A related resource does not exist or is still in use',
  },
  '23505': {
    statusCode: 409,
    code: 'RESOURCE_CONFLICT',
    message: 'Resource already exists',
  },
  '23514': {
    statusCode: 400,
    code: 'CHECK_CONSTRAINT_VIOLATION',
    message: 'A supplied value is invalid',
  },
  '22P02': {
    statusCode: 400,
    code: 'INVALID_VALUE_FORMAT',
    message: 'A supplied value has an invalid format',
  },
  '40001': {
    statusCode: 503,
    code: 'TRANSACTION_CONFLICT',
    message: 'The operation could not be completed; please retry',
  },
  '40P01': {
    statusCode: 503,
    code: 'DATABASE_DEADLOCK',
    message: 'The operation could not be completed; please retry',
  },
}

export const POSTGRES_CONSTRAINT_MAP: Readonly<Record<string, DatabaseErrorDefinition>> = {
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
}

export const resolvePostgresError = ({
  code,
  constraint,
}: PostgresDriverError): DatabaseErrorDefinition | undefined => {
  if (constraint) {
    const constraintError = POSTGRES_CONSTRAINT_MAP[constraint]

    if (constraintError) {
      return constraintError
    }
  }

  return code ? POSTGRES_ERROR_MAP[code] : undefined
}
