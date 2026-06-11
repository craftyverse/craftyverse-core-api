import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createError from 'http-errors'

export const UserExistsSchema: RouteSchema = {
  description: 'Check if user is registered',
  tags: ['auth'],
  querystring: CoreTypes.auth.UserExistsQueryStringSchema,
}

export const UserExistsRouteOptions = {
  requiresAccessToken: false,
  schema: UserExistsSchema,
}

export const userExistsController = async (
  request: FastifyRequest<{
    Querystring: CoreTypes.auth.UserExistsQueryString
    Reply: CoreTypes.auth.UserExistsResponse
  }>,
  reply: FastifyReply,
) => {
  const authService = request.server.services.auth(request.log)
  const email = decodeURIComponent(request.query.email.trim())

  const userExists = await authService.userExists(email)

  if (!userExists) {
    request.log.error({
      message: 'User not found',
      status: createError.NotFound,
    })
  }

  return reply.send({
    email,
    userExists,
  })
}
