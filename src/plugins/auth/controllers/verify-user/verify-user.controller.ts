import {
  VerifyUserRequestSchema,
  type VerifyUserReply,
  type VerifyUserRequest,
} from '@/plugins/auth/controllers/verify-user/verify-user.schema'
import { getRequestServices } from '@/services'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const VerifyUserSchema: RouteSchema = {
  description: 'Verify user otp',
  tags: ['auth'],
  body: VerifyUserRequestSchema,
}

export const VerifyUserRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: VerifyUserSchema,
}

export const verifyUserController = async (
  request: FastifyRequest<{
    Body: VerifyUserRequest
    Reply: VerifyUserReply
  }>,
  reply: FastifyReply,
) => {
  const { email, otp } = request.body
  const { auth: authService, user: userService } = getRequestServices(request)
  const existingUser = await userService.findByEmail(email)

  if (!existingUser) {
    const message = 'user does not exist'
    request.log.error({ message, user_email: email })
    throw createHttpError.NotFound(message)
  }

  const verifyOtpResponse = await authService.verifyUser({
    user: existingUser,
    otp,
  })

  if (verifyOtpResponse.updates) {
    await userService.updateByEmail(email, verifyOtpResponse.updates)
  }

  return reply.send({
    id: existingUser.id,
    firstName: existingUser.firstName,
    lastName: existingUser.lastName,
    email: existingUser.email,
    otpAttempts: verifyOtpResponse.updates?.otpAttempts,
    verified: verifyOtpResponse.verified,
  })
}
