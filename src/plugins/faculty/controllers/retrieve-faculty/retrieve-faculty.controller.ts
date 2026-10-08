import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const RetrieveFacultySchema: RouteSchema = {
  params: CoreTypes.faculty.RetrieveFacultyParamSchema,
  description: 'Retrieve a single faculty',
  tags: ['faculty'],
  response: {
    200: CoreTypes.faculty.RetrieveFacultyReplySchema,
  },
}

export const RetrieveFacultyRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: RetrieveFacultySchema,
}

export const retrieveFacultyController = async (
  request: FastifyRequest<{
    Params: CoreTypes.faculty.RetrieveFacultyParam
    Reply: CoreTypes.faculty.RetrieveFacultyReply
  }>,
  reply: FastifyReply,
) => {
  const { faculty: facultyService } = getRequestServices(request)

  if (!request || !request.params) {
    const message = 'There is insufficient data to retrieve requested resources'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }

  const response = await facultyService.retrieveFaculty(request.params.facultyId)

  return reply.status(200).send(response)
}
