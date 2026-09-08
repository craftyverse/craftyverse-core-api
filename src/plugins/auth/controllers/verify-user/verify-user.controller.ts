import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const VerifyUserSchema: RouteSchema = {
  description: 'Verify user otp',
  tags: ['auth'],
  body: CoreTypes.auth.VerifyUserRequestSchema,
  response: {
    200: CoreTypes.auth.VerifyUserReplySchema,
  },
}

export const VerifyUserRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: VerifyUserSchema,
}

export const verifyUserController = async (
  request: FastifyRequest<{
    Body: CoreTypes.auth.VerifyUserRequest
    Reply: CoreTypes.auth.VerifyUserReply
  }>,
  reply: FastifyReply,
) => {
  const { email, otp } = request.body
  const { auth: authService, user: userService } = getRequestServices(request)
  const existingUser = await userService.findOneBy({ email })

  if (!existingUser) {
    const message = 'user does not exist'
    request.log.error({ message, user_email: email })
    throw createHttpError.NotFound(message)
  }

  const verifyOtpResponse = await authService.verifyUser({
    user: existingUser,
    otp,
  })

  const user = verifyOtpResponse.updates
    ? await userService.updateByEmail(email, verifyOtpResponse.updates)
    : existingUser

  return reply.send(user)
}
