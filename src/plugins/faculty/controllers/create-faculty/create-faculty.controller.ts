import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const CreateFacultySchema: RouteSchema = {
  body: CoreTypes.faculty.CreateFacultyRequestSchema,
  description: 'Create a faculty',
  tags: ['faculty'],
  response: {
    200: CoreTypes.faculty.CreateFacultyReplySchema,
  },
}

export const CreateFacultyRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: CreateFacultySchema,
}

export const createFacultyController = async (
  request: FastifyRequest<{
    Body: CoreTypes.faculty.CreateFacultyRequest
    Reply: CoreTypes.faculty.CreateFacultyReply
  }>,
  reply: FastifyReply,
) => {
  const body = request.body
  const { faculty: facultyService } = getRequestServices(request)

  const createFacultyResponse = await facultyService.createFaculty(body)

  if (!createFacultyResponse) {
    const message = 'Failed to create faculty'
    request.log.error({ message })
    throw createHttpError.BadGateway(message)
  } else {
    return reply.send(createFacultyResponse)
  }
}
