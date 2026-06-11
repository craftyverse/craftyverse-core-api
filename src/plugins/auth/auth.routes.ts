import {
  UserExistsRouteOptions,
  userExistsController,
} from '@/plugins/auth/controllers/user-exists/user-exists.controller'
import type { FastifyInstance } from 'fastify'

export const authRoutes = (fastify: FastifyInstance) => {
  fastify.get('/user-exists', UserExistsRouteOptions, userExistsController)
}

export default async function (fastify: FastifyInstance) {
  fastify.register(authRoutes, { prefix: '/auth' })
}
