import type { FastifyInstance } from 'fastify'

import { healthController } from '@/plugins/health/controllers/health.controller'

/**
 * Registers health check routes for the API.
 *
 * @param app - Fastify instance receiving the health routes.
 */
export default async function healthRoutes(app: FastifyInstance) {
  app.get(
    '/health',
    {
      requiresAccessToken: false,
    },
    healthController,
  )
}
