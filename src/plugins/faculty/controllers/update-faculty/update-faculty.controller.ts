import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const UpdateFacultySchema: RouteSchema = {
  body: CoreTypes.faculty.UpdateFacultyRequestSchema,
  description: 'update a faculty',
  tags: ['faculty'],
  response: {
    200: CoreTypes.faculty.UpdateFacultyReplySchema,
  },
}

export const UpdateFacultyRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: UpdateFacultySchema,
}

export const updateFacultyController = async (
  request: FastifyRequest<{
    Body: CoreTypes.faculty.UpdateFacultyRequest
    Reply: CoreTypes.faculty.UpdateFacultyReply
  }>,
  reply: FastifyReply,
) => {
  const { facultyId, fields } = request.body
  const { faculty: facultyService } = getRequestServices(request)

  if (!request.body.facultyId) {
    const message = 'No faculty Id provided'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }

  const updateFacultyResponse = await facultyService.updateFaculty({ facultyId, fields })

  return reply.status(200).send(updateFacultyResponse)
}
