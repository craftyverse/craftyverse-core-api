import { loginController, LoginRouteOptions } from '@/plugins/auth/controllers/login/login.controller'
import {
  registerUserController,
  RegisterUserRouteOptions,
} from '@/plugins/auth/controllers/register-user/register-user.controller'
import {
  userExistsController,
  UserExistsRouteOptions,
} from '@/plugins/auth/controllers/user-exists/user-exists.controller'
import {
  verifyUserController,
  VerifyUserRouteOptions,
} from '@/plugins/auth/controllers/verify-user/verify-user.controller'
import type { FastifyInstance } from 'fastify'

export const authRoutes = (fastify: FastifyInstance) => {
  /* check user exists **/
  fastify.get('/user-exists', UserExistsRouteOptions, userExistsController)

  /* register user **/
  fastify.post('/register', RegisterUserRouteOptions, registerUserController)

  /* verify user **/
  fastify.post('/verify-user', VerifyUserRouteOptions, verifyUserController)

  /* login */
  fastify.post('/login', LoginRouteOptions, loginController)
}

export default async function (fastify: FastifyInstance) {
  fastify.register(authRoutes, { prefix: '/auth' })
}
