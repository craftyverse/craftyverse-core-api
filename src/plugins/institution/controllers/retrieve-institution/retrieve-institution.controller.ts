import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const RetrieveInstitutionsSchema: RouteSchema = {
  params: CoreTypes.institution.RetrieveInstitutionParamSchema,
  description: 'Retrieving a single institution',
  tags: ['institution'],
  response: {
    200: CoreTypes.institution.RetrieveInstitutionReplySchema,
  },
}

export const RetrieveInstitutionRouteoptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: RetrieveInstitutionsSchema,
}

export const retrieveInstitutionController = async (
  request: FastifyRequest<{
    Params: CoreTypes.institution.RetrieveInstitutionParam
    Reply: CoreTypes.institution.RetrieveInstitutionReply
  }>,
  reply: FastifyReply,
) => {
  const { institution: institutionService } = getRequestServices(request)

  const reuqestedInstitutiton = await institutionService.retrieveInstitution(request.params)

  if (!reuqestedInstitutiton) {
    const message = 'Failed to create location'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }

  return reply.status(200).send(reuqestedInstitutiton)
}
