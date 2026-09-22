import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const UpdateInstitutionSchema: RouteSchema = {
  params: CoreTypes.institution.UpdateInstitutionParamSchema,
  body: CoreTypes.institution.UpdateInstitutionRequestSchema,
  description: 'update institution',
  tags: ['institution'],
  response: {
    200: CoreTypes.institution.UpdateInstitutionReplySchema,
  },
}

export const UpdateInstitutionRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: UpdateInstitutionSchema,
}

export const updateInstitutionController = async (
  request: FastifyRequest<{
    Body: CoreTypes.institution.UpdateInstitutionRequest
    Params: CoreTypes.institution.UpdateInstitutionParam
    Reply: CoreTypes.institution.UpdateInstitutionReply
  }>,
  reply: FastifyReply,
) => {
  const { institutionId } = request.params

  const { institution: institutionService } = getRequestServices(request)

  if (!institutionId) {
    const message = 'No params provided'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }

  const updateInstitutionResponse = await institutionService.updateInstitution({
    param: request.params,
    request: request.body,
  })

  return reply.status(200).send(updateInstitutionResponse)
}
