import {
  createInstitutionController,
  CreateInstitutionRouteOptions,
} from '@/plugins/institution/controllers/create-institution/create-institution.controller'
import {
  listInstitutionController,
  ListInstitutionRouteOptions,
} from '@/plugins/institution/controllers/list-institution/list-institution.controller'
import type { FastifyInstance } from 'fastify'

export const institutionRoutes = (fastify: FastifyInstance) => {
  fastify.post('/', CreateInstitutionRouteOptions, createInstitutionController)
  fastify.get('/', ListInstitutionRouteOptions, listInstitutionController)
}

export default async function (fastify: FastifyInstance) {
  fastify.register(institutionRoutes, { prefix: '/institution' })
}
