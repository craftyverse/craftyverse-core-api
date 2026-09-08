import {
  createFacultyController,
  CreateFacultyRouteOptions,
} from '@/plugins/faculty/controllers/create-faculty/create-faculty.controller'
import type { FastifyInstance } from 'fastify'

export const facultyRoutes = (fastify: FastifyInstance) => {
  fastify.post('/', CreateFacultyRouteOptions, createFacultyController)
}

export default async function (fastify: FastifyInstance) {
  fastify.register(facultyRoutes, { prefix: '/faculty' })
}
