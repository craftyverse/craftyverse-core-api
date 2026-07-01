import { type Static, Type } from '@sinclair/typebox'

export const RegisterUserStatusSchema = Type.Union([Type.Literal('unverified'), Type.Literal('verified')])

export type RegisterUserStatus = Static<typeof RegisterUserStatusSchema>

export const RegisterUserRequestSchema = Type.Object({
  firstName: Type.String(),
  lastName: Type.String(),
  email: Type.String(),
  password: Type.String(),
  confirmPassword: Type.String(),
})

export type RegisterUserRequest = Static<typeof RegisterUserRequestSchema>

export const RegisterUserReplySchema = Type.Object({
  id: Type.String(),
  firstName: Type.String(),
  lastName: Type.String(),
  email: Type.String(),
  status: RegisterUserStatusSchema,
})

export type RegisterUserReply = Static<typeof RegisterUserReplySchema>
