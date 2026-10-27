import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const CreateSubjectSchema: RouteSchema = {
  body: CoreTypes.subject.CreateSubjectRequestSchema,
  description: 'create single subject',
  tags: ['subject'],
  response: {
    200: CoreTypes.subject.CreateSubjectReplySchema,
  },
}

export const CreateSubjectRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: CreateSubjectSchema,
}

export const createSubjectController = async (
  request: FastifyRequest<{
    Body: CoreTypes.subject.CreateSubjectRequest
    Reply: CoreTypes.subject.CreateSubjectReply
  }>,
  reply: FastifyReply<{
    Reply: CoreTypes.subject.CreateSubjectReply
  }>,
) => {
  const body = request.body

  if (!body) {
    const message = 'No body was provided'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }
  const { subject: subjectService } = getRequestServices(request)

  const createSubjectResponse = await subjectService.createSubject(body)

  return reply.status(200).send(createSubjectResponse)
}
