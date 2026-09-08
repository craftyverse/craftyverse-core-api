import { transformUserReply } from '@/dto/user-response'
import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const LoginSchema: RouteSchema = {
  body: CoreTypes.auth.LoginRequestSchema,
  description: 'Login user',
  tags: ['auth'],
  response: {
    200: CoreTypes.auth.LoginReplySchema,
  },
}

export const LoginRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: LoginSchema,
}

export const loginController = async (
  request: FastifyRequest<{
    Body: CoreTypes.auth.LoginRequest
    Reply: CoreTypes.auth.LoginReply
  }>,
  reply: FastifyReply,
) => {
  const { email, password } = request.body

  const { auth: authService, user: userservice } = getRequestServices(request)

  const existingUser = await userservice.findOneBy({ email })

  if (!existingUser) {
    const message = 'user not found'
    request.log.error({ message, email })
    throw createHttpError.NotFound(message)
  }

  const user = transformUserReply(existingUser)
  const authResponse = await authService.login({ email, password })

  const response = {
    ...authResponse,
    user,
  }

  return reply.send(response)
}
