import {
  createSubjectController,
  CreateSubjectRouteOptions,
} from '@/plugins/subject/controller/create-subject/create-subject.controller'
import {
  retrieveSubjectController,
  RetrieveSubjectRouteOptions,
} from '@/plugins/subject/controller/retrieve-subject/retrieve-subject.controller'
import {
  searchSubjectController,
  SearchSubjectRouteOptions,
} from '@/plugins/subject/controller/search-subject/search-subject.controller'
import type { FastifyInstance } from 'fastify'

export const subjectRoutes = (fastify: FastifyInstance) => {
  fastify.post('/', CreateSubjectRouteOptions, createSubjectController)
  fastify.get('/', SearchSubjectRouteOptions, searchSubjectController)
  fastify.get('/:subjectId', RetrieveSubjectRouteOptions, retrieveSubjectController)
}

export default async function (fastify: FastifyInstance) {
  fastify.register(subjectRoutes, { prefix: '/subject' })
}
