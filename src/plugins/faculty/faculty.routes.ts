import {
  createFacultyController,
  CreateFacultyRouteOptions,
} from '@/plugins/faculty/controllers/create-faculty/create-faculty.controller'
import {
  listFacultyController,
  ListFacultyRouteOptions,
} from '@/plugins/faculty/controllers/list-faculty/list-faculty.controller'
import {
  retrieveFacultyController,
  RetrieveFacultyRouteOptions,
} from '@/plugins/faculty/controllers/retrieve-faculty/retrieve-faculty.controller'
import {
  updateFacultyController,
  UpdateFacultyRouteOptions,
} from '@/plugins/faculty/controllers/update-faculty/update-faculty.controller'
import type { FastifyInstance } from 'fastify'

export const facultyRoutes = (fastify: FastifyInstance) => {
  fastify.post('/', CreateFacultyRouteOptions, createFacultyController)
  fastify.get('/institution/:institutionId', ListFacultyRouteOptions, listFacultyController)
  fastify.get('/:facultyId', RetrieveFacultyRouteOptions, retrieveFacultyController)
  fastify.patch('/', UpdateFacultyRouteOptions, updateFacultyController)
}

export default async function (fastify: FastifyInstance) {
  fastify.register(facultyRoutes, { prefix: '/faculty' })
}
