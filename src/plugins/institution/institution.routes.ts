import {
  createInstitutionController,
  CreateInstitutionRouteOptions,
} from '@/plugins/institution/controllers/create-institution/create-institution.controller'
import type { FastifyInstance } from 'fastify'

export const institutionRoutes = (fastify: FastifyInstance) => {
  fastify.post('/', CreateInstitutionRouteOptions, createInstitutionController)
}

export default async function (fastify: FastifyInstance) {
  fastify.register(institutionRoutes, { prefix: '/institution' })
}
