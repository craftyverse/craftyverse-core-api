import { config } from '@/config/env'
import { resolveStoredLogoObject } from '@/plugins/institution/service/util/resolve-logo-object'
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
  const { institution: institutionService, s3 } = getRequestServices(request)

  const requestedInstitutiton = await institutionService.retrieveInstitution(request.params)

  if (!requestedInstitutiton) {
    const message = 'Failed to create location'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }

  const logoObject = resolveStoredLogoObject(
    requestedInstitutiton.logoAssetId,
    config.services.aws.s3.assets.bucketName,
  )
  const response = logoObject
    ? { ...requestedInstitutiton, logoAssetId: await s3.presignGetObject(logoObject) }
    : requestedInstitutiton

  return reply.status(200).send(response)
}
