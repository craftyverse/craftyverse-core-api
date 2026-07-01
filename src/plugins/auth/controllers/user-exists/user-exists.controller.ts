import { CoreTypes } from '@craftyverse/types'
import { getRequestServices } from '@/services'
import type { FastifyReply, FastifyRequest } from 'fastify'

export const UserExistsSchema: RouteSchema = {
  description: 'Check if user is registered',
  tags: ['auth'],
  querystring: CoreTypes.auth.UserExistsQueryStringSchema,
}

export const UserExistsRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: UserExistsSchema,
}

export const userExistsController = async (
  request: FastifyRequest<{
    Querystring: CoreTypes.auth.UserExistsQueryString
    Reply: CoreTypes.auth.UserExistsResponse
  }>,
  reply: FastifyReply,
) => {
  const { auth: authService } = getRequestServices(request)
  const email = decodeURIComponent(request.query.email.trim())

  const userExists = await authService.userExists(email)

  return reply.send({
    email,
    userExists,
  })
}
