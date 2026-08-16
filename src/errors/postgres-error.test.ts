import { describe, expect, it } from 'vitest'

import { resolvePostgresError } from './postgres-error'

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
