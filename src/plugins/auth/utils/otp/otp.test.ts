import crypto from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createOtpRecord, generateOtp, hashOtp, verifyOtp } from './otp'

const mockRandomInt = (value: number) => {
  return vi
    .spyOn(crypto, 'randomInt')
    .mockImplementation((() => value) as (min: number, max: number) => number)
}

describe('otp utilities', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('FUNCTION - generateOtp', () => {
    it('generates a six digit OTP using the configured numeric bounds', () => {
      const randomInt = mockRandomInt(123456)

      expect(generateOtp()).toBe('123456')
      expect(randomInt).toHaveBeenCalledWith(100000, 999998)
    })
  })

  describe('FUNCTION - hashOtp', () => {
    it('returns the sha256 hex digest for an OTP', () => {
      expect(hashOtp('123456')).toBe(
        '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92',
      )
    })

    it('returns different hashes for different OTP values', () => {
      expect(hashOtp('123456')).not.toBe(hashOtp('654321'))
    })
  })

  describe('FUNCTION - createOtpRecord', () => {
    it('creates an OTP record with the generated OTP, hash, expiry, attempt count, and used flag', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
      mockRandomInt(234567)

      expect(createOtpRecord()).toEqual({
        otp: '234567',
        hashedOtp: hashOtp('234567'),
        expiresAt: new Date('2026-01-01T00:05:00.000Z'),
        attmepts: 0,
        used: false,
      })
    })
  })

  describe('FUNCTION - verifyOtp', () => {
    it('returns a missing-code failure when the submitted OTP is empty', () => {
      expect(
        verifyOtp({
          submittedOtp: '',
          hashedOtp: hashOtp('123456'),
          attempts: 0,
        }),
      ).toEqual({ match: false, reason: 'Missing OTP code' })
    })

    it('returns a missing-code failure when the stored hash is missing', () => {
      expect(
        verifyOtp({
          submittedOtp: '123456',
          attempts: 0,
        }),
      ).toEqual({ match: false, reason: 'Missing OTP code' })
    })

    it('returns a too-many-attempts failure before comparing hashes', () => {
      expect(
        verifyOtp({
          submittedOtp: '123456',
          hashedOtp: hashOtp('123456'),
          attempts: 5,
        }),
      ).toEqual({ match: false, reason: 'Too many attempts' })
    })

    it('returns an OTP mismatch failure when the submitted OTP hash differs from the stored hash', () => {
      expect(
        verifyOtp({
          submittedOtp: '000000',
          hashedOtp: hashOtp('123456'),
          attempts: 4,
        }),
      ).toEqual({ matched: false, reason: 'otp does not match' })
    })

    it('returns undefined when the submitted OTP hash matches the stored hash', () => {
      expect(
        verifyOtp({
          submittedOtp: '123456',
          hashedOtp: hashOtp('123456'),
          attempts: 0,
        }),
      ).toBeUndefined()
    })
  })
})
