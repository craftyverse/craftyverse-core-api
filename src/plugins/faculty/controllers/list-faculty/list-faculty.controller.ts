import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const ListFacultySchema: RouteSchema = {
  params: CoreTypes.faculty.ListFacultyParamSchema,
  querystring: CoreTypes.faculty.ListFacultyQueryStringSchema,
  description: 'Listing faculties within an institution',
  tags: ['faculty'],
  response: {
    200: CoreTypes.faculty.ListFacultyReplySchema,
  },
}

export const ListFacultyRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: ListFacultySchema,
}

export const listFacultyController = async (
  request: FastifyRequest<{
    Querystring: CoreTypes.faculty.ListFacultyQueryString
    Params: CoreTypes.faculty.ListFacultyParam
    Reply: CoreTypes.faculty.ListFacultyReply
  }>,
  reply: FastifyReply,
) => {
  const { faculty: facultyService } = getRequestServices(request)

  if (!request || !request.query || !request.params) {
    const message = 'There is insufficient data to retrieve requested resources'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }

  const response = await facultyService.listFaculties({ query: request.query, param: request.params })

  return reply.status(200).send(response)
}
