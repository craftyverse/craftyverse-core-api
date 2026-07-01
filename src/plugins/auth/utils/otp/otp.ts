import { MINUTE, SECOND_MS } from '@/config/helpers'
import crypto from 'node:crypto'

const OTP_LENGTH = 6
const OTP_EXPIRE_DURATION = 5 * MINUTE * SECOND_MS // 5 minutes

export const generateOtp = (): string => {
  const minOtpLimit = 10 ** (OTP_LENGTH - 1)
  const maxOtpLimit = 10 ** OTP_LENGTH - 1

  return crypto.randomInt(minOtpLimit, maxOtpLimit - 1).toString()
}

export const hashOtp = (otp: string): string => {
  return crypto.createHash('sha256').update(otp).digest('hex')
}

export const createOtpRecord = () => {
  const otp = generateOtp()

  return {
    otp,
    hashedOtp: hashOtp(otp),
    expiresAt: new Date(Date.now() + OTP_EXPIRE_DURATION),
    attmepts: 0,
    used: false,
  }
}

export const verifyOtp = (params: {
  submittedOtp: string
  hashedOtp?: string | undefined
  expiresAt?: Date | undefined
  attempts: number
}) => {
  if (!params.submittedOtp || !params.hashedOtp) {
    return { match: false, reason: 'Missing OTP code' }
  }

  if (params.attempts >= 5) {
    return { match: false, reason: 'Too many attempts' }
  }

  const submittedHashOtp = hashOtp(params.submittedOtp)

  if (submittedHashOtp !== params.hashedOtp) {
    return { matched: false, reason: 'otp does not match' }
  }
}
