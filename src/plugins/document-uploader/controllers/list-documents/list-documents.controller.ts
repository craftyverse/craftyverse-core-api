import { transformUserReply } from '@/dto/user-response'
import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

export const ListDocumentsSchema: RouteSchema = {
  body: CoreTypes.documentUploader.ListDocumentsRequestSchema,
  description: 'List documents for a specific user',
  tags: ['document-uploader'],
  response: {
    200: CoreTypes.documentUploader.ListDocumentsReplySchema,
  },
}

export const ListDocumentsRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: ListDocumentsSchema,
}

export const listDocumentsController = async (
  request: FastifyRequest<{
    Body: CoreTypes.documentUploader.ListDocumentsRequest
    Reply: CoreTypes.documentUploader.ListDocumentsReply
  }>,
  reply: FastifyReply<{
    Reply: CoreTypes.documentUploader.ListDocumentsReply
  }>,
) => {
  const { user: userService, document: documentUploadService } = getRequestServices(request)
  const body = request.body

  const existingUser = await userService.findOneBy({ email: body.userEmail })

  if (!existingUser) {
    const message = 'The provided user does not exists'
    request.log.error({ userEmail: body.userEmail, message })
    throw createHttpError.NotFound(message)
  }

  const documentResponse = await documentUploadService.listDocuments({
    userId: existingUser.id,
  })

  return reply.send({
    user: transformUserReply(existingUser),
    documents: documentResponse.documents,
  })
}
