import { transformInstitution } from '@/dto/institution-response'
import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'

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
  const { page = 1, pageSize = 20 } = request.query

  const listInstitutionResponse = await institutionService.listInstitution({ page, pageSize })

  const response: CoreTypes.institution.ListInstitutionResponse = {
    data: listInstitutionResponse.data.map((insitution) => transformInstitution(insitution)),
    pagination: listInstitutionResponse.pagination,
  }

  return reply.send(response)
}
