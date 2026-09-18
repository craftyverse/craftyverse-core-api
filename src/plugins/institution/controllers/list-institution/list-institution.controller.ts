import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const ListInstitutionSchema: RouteSchema = {
  querystring: CoreTypes.institution.ListInstitutionQueryStringSchema,
  description: 'List institutions',
  tags: ['institution'],
  response: {
    200: CoreTypes.institution.ListInstitutionResponseSchema,
  },
}

export const ListInstitutionRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: ListInstitutionSchema,
}

export const listInstitutionController = async (
  request: FastifyRequest<{
    Querystring: CoreTypes.institution.ListInstitutionQueryString
    Reply: CoreTypes.institution.ListInstitutionResponse
  }>,
  reply: FastifyReply,
) => {
  const { institution: institutionService } = getRequestServices(request)

  if (!request.query) {
    const message = 'Missing query parameters'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }

  const response = await institutionService.listInstitution(request.query)

  return reply.status(200).send(response)
}
