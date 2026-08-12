import { describe, expect, it } from 'vitest'

import { resolvePostgresError } from './postgres-error'

describe('resolvePostgresError', () => {
  it('prefers a business-specific constraint error over its generic PostgreSQL error', () => {
    expect(
      resolvePostgresError({
        code: '23505',
        constraint: 'UQ_institution_active_domain',
      }),
    ).toEqual({
      statusCode: 409,
      code: 'INSTITUTION_DOMAIN_CONFLICT',
      message: 'An institution with this domain already exists',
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
