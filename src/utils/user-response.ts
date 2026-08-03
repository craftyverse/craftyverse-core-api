import type { UserEntity } from '@/models/users.model'
import { CommonTypes } from '@craftyverse/types'
import { Value } from '@sinclair/typebox/value'
import createHttpError from 'http-errors'

export const isUserStatus = (status: string): status is CommonTypes.UserStatus =>
  Value.Check(CommonTypes.UserStatusSchema, status)

export const isUserRole = (role: string): role is CommonTypes.UserRole => Value.Check(CommonTypes.UserRoleSchema, role)

export const transformUserReply = (user: UserEntity): CommonTypes.User => {
  const status = user.status ?? null
  const role = user.role

  if (status !== null && !isUserStatus(status)) {
    throw createHttpError.InternalServerError(`User has an invalid status: ${status}`)
  }

  if (!role || !isUserRole(role)) {
    throw createHttpError.InternalServerError('User does not have a valid role')
  }

  return {
    id: user.id,
    auth0UserId: user.auth0UserId ?? null,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    status,
    otpHash: user.otpHash ?? null,
    otpHashExpiration: user.otpHashExpiration ?? null,
    otpAttempts: user.otpAttempts,
    otpLastSentAt: user.otpLastSentAt ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    deletedAt: user.deletedAt?.toISOString() ?? null,
    role,
  }
}
