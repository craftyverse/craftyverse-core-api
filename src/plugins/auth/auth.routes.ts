import {
  registerUserController,
  RegisterUserRouteOptions,
} from '@/plugins/auth/controllers/register-user/register-user.controller'
import {
  userExistsController,
  UserExistsRouteOptions,
} from '@/plugins/auth/controllers/user-exists/user-exists.controller'
import type { FastifyInstance } from 'fastify'

export const authRoutes = (fastify: FastifyInstance) => {
  fastify.get('/user-exists', UserExistsRouteOptions, userExistsController)
  fastify.post('/register', RegisterUserRouteOptions, registerUserController)
}

export default async function (fastify: FastifyInstance) {
  fastify.register(authRoutes, { prefix: '/auth' })
}
