import {
  UploadDocumentRouteOptions,
  uploadDocumentController,
} from '@/plugins/document-uploader/controllers/upload-document/upload-document.controller'
import type { FastifyInstance } from 'fastify'

/**
 * Registers the authenticated document upload endpoint.
 *
 * @param fastify - Fastify instance receiving the document uploader routes.
 */
export const documentUploaderRoutes = (fastify: FastifyInstance) => {
  fastify.post('/upload', UploadDocumentRouteOptions, uploadDocumentController)
}

/**
 * Mounts the document uploader routes under the `/document-uploader` prefix.
 *
 * This default export is discovered automatically by Fastify's autoloader.
 *
 * @param fastify - Fastify instance on which to register the prefixed routes.
 */
export default async function (fastify: FastifyInstance) {
  fastify.register(documentUploaderRoutes, { prefix: '/document-uploader' })
}
