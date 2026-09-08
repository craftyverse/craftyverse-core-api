export type DatabaseErrorDefinition = {
  statusCode: number
  code: string
  message: string
}

export type PostgresDriverError = {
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

export const resolvePostgresError = (
  { code, constraint }: PostgresDriverError,
  constraintMap: Readonly<Record<string, DatabaseErrorDefinition>> = {},
): DatabaseErrorDefinition | undefined => {
  if (constraint) {
    const constraintError = constraintMap[constraint]

    if (constraintError) {
      return constraintError
    }
  }

  return code ? POSTGRES_ERROR_MAP[code] : undefined
}

/** Throws a mapped HTTP error, or propagates an unrecognised error unchanged. */
export const throwPostgresHttpError = (
  error: unknown,
  logger: Pick<FastifyBaseLogger, 'warn'>,
  constraintMap: Readonly<Record<string, DatabaseErrorDefinition>> = {},
): never => {
  if (!(error instanceof QueryFailedError)) {
    throw error
  }

  const databaseError = resolvePostgresError(error.driverError as PostgresDriverError, constraintMap)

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
import type { FastifyBaseLogger } from 'fastify'
import createHttpError from 'http-errors'
import { QueryFailedError } from 'typeorm'
