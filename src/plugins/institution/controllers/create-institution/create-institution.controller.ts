import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const CreateInstitutionSchema: RouteSchema = {
  body: CoreTypes.institution.CreateInstitutionRequestSchema,
  description: 'Create an institution',
  tags: ['institution'],
  response: {
    200: CoreTypes.institution.CreateInstitutionReplySchema,
  },
}

export const CreateInstitutionRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: CreateInstitutionSchema,
}

export const createInstitutionController = async (
  request: FastifyRequest<{
    Body: CoreTypes.institution.CreateInstitutionRequest
    Reply: CoreTypes.institution.CreateInstitutionReply
  }>,
  reply: FastifyReply,
) => {
  const body = request.body
  const { location, ...institutionDetails } = body
  const { location: locationService, institution: institutionService } = getRequestServices(request)

  const createLocationResponse = await locationService.createLocation(location)
  let locationId: string

  if (!createLocationResponse) {
    const message = 'Failed to create location'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  } else {
    locationId = createLocationResponse.id
  }

  const institutionRequestBody = {
    ...institutionDetails,
    locationId,
    status: 'draft',
  }

  const createInstitutionResponse = await institutionService.createInstitution(institutionRequestBody)

  if (!createInstitutionResponse) {
    const message = 'Failed to create institution'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  } else {
    return reply.send(createInstitutionResponse)
  }
}
