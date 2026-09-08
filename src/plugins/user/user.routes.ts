import {
  RetrieveUserRouteOptions,
  retrieveUserController,
} from '@/plugins/user/controllers/retrieve-user/retrieve-user.controller'
import type { FastifyInstance } from 'fastify'

export const userRoutes = (fastify: FastifyInstance) => {
  fastify.get('/lookup', RetrieveUserRouteOptions, retrieveUserController)
}

export default async function (fastify: FastifyInstance) {
  fastify.register(userRoutes, { prefix: '/user' })
}
