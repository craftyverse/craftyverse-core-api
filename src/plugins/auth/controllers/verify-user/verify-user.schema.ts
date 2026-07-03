import { type Static, Type } from '@sinclair/typebox'

export const VerifyUserRequestSchema = Type.Object({
  otp: Type.String(),
  email: Type.String(),
})

export type VerifyUserRequest = Static<typeof VerifyUserRequestSchema>

export const VerifyUserReplySchema = Type.Object({
  id: Type.String(),
  firstName: Type.String(),
  lastName: Type.String(),
  email: Type.String(),
  otpAttempts: Type.String(),
  verified: Type.Boolean(),
})

export type VerifyUserReply = Static<typeof VerifyUserReplySchema>
