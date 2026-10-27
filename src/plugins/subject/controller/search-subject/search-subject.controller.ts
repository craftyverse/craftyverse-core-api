import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const SearchSubjectSchema: RouteSchema = {
  querystring: CoreTypes.subject.SearchSubjectQueryStringSchema,
  description: 'Search subjects',
  tags: ['subject'],
  response: {
    200: CoreTypes.subject.SearchSubjectReplySchema,
  },
}

export const SearchSubjectRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: SearchSubjectSchema,
}

export const searchSubjectController = async (
  request: FastifyRequest<{
    Querystring: CoreTypes.subject.SearchSubjectQueryString
    Reply: CoreTypes.subject.SearchSubjectReply
  }>,
  reply: FastifyReply<{
    Reply: CoreTypes.subject.SearchSubjectReply
  }>,
) => {
  if (!request.query) {
    const message = 'Missing query parameters'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }

  const { subject: subjectService } = getRequestServices(request)
  const response = await subjectService.searchSubject(request.query)

  return reply.status(200).send(response)
}
