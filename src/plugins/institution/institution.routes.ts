import {
  createInstitutionController,
  CreateInstitutionRouteOptions,
} from '@/plugins/institution/controllers/create-institution/create-institution.controller'
import {
  listInstitutionController,
  ListInstitutionRouteOptions,
} from '@/plugins/institution/controllers/list-institution/list-institution.controller'
import type { FastifyInstance } from 'fastify'
import {
  retrieveInstitutionController,
  RetrieveInstitutionRouteoptions,
} from './controllers/retrieve-institution/retrieve-institution.controller'

export const institutionRoutes = (fastify: FastifyInstance) => {
  fastify.post('/', CreateInstitutionRouteOptions, createInstitutionController)
  fastify.get('/:institutionId', RetrieveInstitutionRouteoptions, retrieveInstitutionController)
  fastify.get('/', ListInstitutionRouteOptions, listInstitutionController)
}

export default async function (fastify: FastifyInstance) {
  fastify.register(institutionRoutes, { prefix: '/institution' })
}
