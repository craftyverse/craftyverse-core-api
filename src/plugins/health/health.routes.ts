import type { FastifyInstance } from 'fastify'

import { healthController } from '@/plugins/health/controllers/health.controller'

export default async function healthRoutes(app: FastifyInstance) {
  app.get('/health', healthController)
}
