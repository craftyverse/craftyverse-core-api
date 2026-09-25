import { config } from '@/config/env'
import { resolveStoredLogoObject } from '@/plugins/institution/service/util/resolve-logo-object'
import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const ListInstitutionSchema: RouteSchema = {
  querystring: CoreTypes.institution.ListInstitutionQueryStringSchema,
  description: 'List institutions',
  tags: ['institution'],
  response: {
    200: CoreTypes.institution.ListInstitutionResponseSchema,
  },
}

export const ListInstitutionRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: ListInstitutionSchema,
}

/**
 * Handles GET /institution by returning a paginated list of institutions.
 *
 * @param request - Request containing pagination options validated by the route schema.
 *   Omitted page and pageSize values default to 1 and 20 respectively.
 * @param reply - Fastify reply used to send the response.
 * @returns An HTTP 200 reply containing institution data and pagination metadata.
 *   Each stored logo is replaced with a temporary URL the browser can load.
 * @throws BadRequest when the query object is missing.
 * @throws Errors from the institution service are propagated to Fastify's error handler.
 */
export const listInstitutionController = async (
  request: FastifyRequest<{
    Querystring: CoreTypes.institution.ListInstitutionQueryString
    Reply: CoreTypes.institution.ListInstitutionResponse
  }>,
  reply: FastifyReply,
) => {
  const { institution: institutionService, s3 } = getRequestServices(request)

  if (!request.query) {
    const message = 'Missing query parameters'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }

  const response = await institutionService.listInstitution(request.query)
  const assetsBucketName = config.services.aws.s3.assets.bucketName
  const data = await Promise.all(
    response.data.map(async (institution) => {
      const logoObject = resolveStoredLogoObject(institution.logoAssetId, assetsBucketName)
      if (!logoObject) return institution

      return {
        ...institution,
        logoAssetId: await s3.presignGetObject(logoObject),
      }
    }),
  )

  return reply.status(200).send({ ...response, data })
}
