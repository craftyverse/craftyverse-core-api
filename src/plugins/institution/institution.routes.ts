import {
  createInstitutionController,
  CreateInstitutionRouteOptions,
} from '@/plugins/institution/controllers/create-institution/create-institution.controller'
import type { FastifyInstance } from 'fastify'
import {
  retrieveInstitutionController,
  RetrieveInstitutionRouteoptions,
} from './controllers/retrieve-institution/retrieve-institution.controller'

export const institutionRoutes = (fastify: FastifyInstance) => {
  fastify.post('/', CreateInstitutionRouteOptions, createInstitutionController)
  fastify.get('/:institutionId', RetrieveInstitutionRouteoptions, retrieveInstitutionController)
}

export default async function (fastify: FastifyInstance) {
  fastify.register(institutionRoutes, { prefix: '/institution' })
}
