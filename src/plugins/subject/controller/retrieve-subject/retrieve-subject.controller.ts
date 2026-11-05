import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const RetrieveSubjectSchema: RouteSchema = {
  params: CoreTypes.subject.RetrieveSubjectParamSchema,
  description: 'retrieve a single subject including its offerings and shared resources',
  tags: ['subject'],
  response: {
    200: CoreTypes.subject.RetireveSubjectReplySchema,
  },
}

export const RetrieveSubjectRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: RetrieveSubjectSchema,
}

export const retrieveSubjectController = async (
  request: FastifyRequest<{
    Params: CoreTypes.subject.RetrieveSubjectParam
    Reply: CoreTypes.subject.RetireveSubjectReply
  }>,
  reply: FastifyReply<{
    Reply: CoreTypes.subject.RetireveSubjectReply
  }>,
) => {
  if (!request.params || !request.params.subjectId) {
    const message = 'no query params provided'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }

  const { subject: subjectService } = getRequestServices(request)

  const subjectResponse = await subjectService.retrieveSubject(request.params)

  return reply.status(200).send(subjectResponse)
}
