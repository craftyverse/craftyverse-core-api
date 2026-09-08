import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const RetrieveUserSchema: RouteSchema = {
  params: CoreTypes.user.RetrieveUserQueryParamSchema,
  description: 'Retrieve a single user by email or auth0UserId',
  tags: ['user'],
  response: {
    200: CoreTypes.user.RetrieveUserReplySchema,
  },
}

export const RetrieveUserRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: RetrieveUserSchema,
}

const getUserUserQueryField = ({ email, auth0UserId }: CoreTypes.user.RetrieveUserQueryParam) => {
  if (email) return { email }
  if (auth0UserId) return { auth0UserId }

  return undefined
}

export const retrieveUserController = async (
  request: FastifyRequest<{
    Querystring: CoreTypes.user.RetrieveUserQueryParam
    Reply: CoreTypes.user.RetrieveUserReply
  }>,
  reply: FastifyReply,
) => {
  const { user: userService } = getRequestServices(request)
  const queryField = getUserUserQueryField(request.query)

  if (!queryField) {
    throw createHttpError.BadRequest('email or auth0UserId is required')
  }

  const existingUser = await userService.findOneBy(queryField)

  return reply.status(200).send(existingUser)
}
