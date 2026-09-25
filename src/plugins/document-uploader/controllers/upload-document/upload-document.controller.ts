import { config } from '@/config/env'
import { getMultipartTextField } from '@/plugins/document-uploader/utils/multipart/multipart'
import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createHttpError from 'http-errors'

/**
 * OpenAPI metadata for the document upload endpoint.
 */
export const UploadDocumentSchema: RouteSchema = {
  description: 'Upload a document',
  tags: ['document-uploader'],
  response: {
    201: CoreTypes.documentUploader.UploadDocumentReplySchema,
  },
}

/**
 * Fastify options that require callers to provide a valid service token.
 */
export const UploadDocumentRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
}

/**
 * Handles an authenticated document upload request.
 *
 * @param request - Incoming Fastify request.
 * @param reply - Fastify reply used to send the upload result.
 * @returns The Fastify reply containing the document upload response.
 */
export const uploadDocumentController = async (
  request: FastifyRequest<{
    Reply: CoreTypes.documentUploader.UploadDocumentReply
  }>,
  reply: FastifyReply,
) => {
  const { user: userservice, document: documentUploadService } = getRequestServices(request)

  if (!request.isMultipart()) {
    const message = 'Contents must be a file'
    request.log.error({ message })
    throw createHttpError.UnsupportedMediaType(message)
  }

  const uploadedFile = await request.file({
    limits: {
      files: 1,
      fieldSize: config.general.maxFileUploadSize,
    },
  })

  if (!uploadedFile) {
    const message = 'A file is required'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }

  if (uploadedFile.fieldname !== 'file') {
    uploadedFile.file.resume()
    const message = 'he uploaded file must use the field name "file"'
    request.log.error({ message })
    throw createHttpError.BadRequest(message)
  }

  const folderPath = getMultipartTextField(uploadedFile.fields, 'folderPath')
  const userEmail = getMultipartTextField(uploadedFile.fields, 'userEmail')
  const userIdField = getMultipartTextField(uploadedFile.fields, 'userId')
  const bucketName = getMultipartTextField(uploadedFile.fields, 'bucketName')

  if (!folderPath || !bucketName || (!userEmail && !userIdField)) {
    uploadedFile.file.resume()
    const message = 'Insufficient information to upload document'
    request.log.error({ message })
    throw createHttpError(message)
  }

  const existingUser = userEmail ? await userservice.findOneBy({ email: userEmail }) : null
  const userId = userIdField ?? existingUser?.id

  if (!userId) {
    uploadedFile.file.resume()
    const message = 'provided user does not exist'
    request.log.error({ message })
    throw createHttpError(message)
  }

  const documentUploadResponse = await documentUploadService.uploadDocument({
    bucketName: bucketName,
    userId,
    folderPath: folderPath,
    fileName: uploadedFile.filename,
    body: uploadedFile.file,
    contentType: uploadedFile.mimetype,
  })

  const response: CoreTypes.documentUploader.UploadDocumentReply = {
    objectKey: documentUploadResponse.objectKey,
    messageId: documentUploadResponse.messageId,
    fileSize: uploadedFile.file.bytesRead.toString(),
    url: documentUploadResponse.url,
  }

  return reply.code(201).send(response)
}
