import { QueryFailedError } from 'typeorm'
import { describe, expect, it, vi } from 'vitest'

import { resolvePostgresError, throwPostgresHttpError } from './postgres-error'

describe('resolvePostgresError', () => {
  it('prefers a supplied constraint error over its generic PostgreSQL error', () => {
    const constraintMap = {
      UQ_example_active_name: {
        statusCode: 409,
        code: 'EXAMPLE_NAME_CONFLICT',
        message: 'An example with this name already exists',
      },
    }

    expect(
      resolvePostgresError(
        {
          code: '23505',
          constraint: 'UQ_example_active_name',
        },
        constraintMap,
      ),
    ).toEqual({
      statusCode: 409,
      code: 'EXAMPLE_NAME_CONFLICT',
      message: 'An example with this name already exists',
    })
  })

  it('returns the generic PostgreSQL error when a constraint has no specific mapping', () => {
    expect(resolvePostgresError({ code: '23505', constraint: 'UQ_another_resource' })).toEqual({
      statusCode: 409,
      code: 'RESOURCE_CONFLICT',
      message: 'Resource already exists',
    })
  })

  it('returns undefined for an unknown PostgreSQL error', () => {
    expect(resolvePostgresError({ code: '99999' })).toBeUndefined()
  })
})

describe('throwPostgresHttpError', () => {
  it.each([
    new Error('Application failure'),
    new QueryFailedError('INSERT', [], Object.assign(new Error('Unknown failure'), { code: '99999' })),
  ])('propagates unrecognised errors unchanged without logging', (error) => {
    const logger = { warn: vi.fn() }

    expect(() => throwPostgresHttpError(error, logger)).toThrow(error)
    try {
      throwPostgresHttpError(error, logger)
    } catch (caught) {
      expect(caught).toBe(error)
    }
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it.each([false, true])('maps database errors and preserves their cause (custom constraint: %s)', (custom) => {
    const logger = { warn: vi.fn() }
    const error = new QueryFailedError(
      'INSERT',
      [],
      Object.assign(new Error('Duplicate'), { code: '23505', constraint: 'UQ_example' }),
    )
    const definition = {
      statusCode: 409,
      code: 'EXAMPLE_CONFLICT',
      message: 'Example already exists',
    }
    const expected = custom
      ? definition
      : { statusCode: 409, code: 'RESOURCE_CONFLICT', message: 'Resource already exists' }

    expect(() => throwPostgresHttpError(error, logger, custom ? { UQ_example: definition } : undefined)).toThrow(
      expect.objectContaining({ ...expected, cause: error }),
    )
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith({ message: expected.message, code: expected.code })
  })
})
