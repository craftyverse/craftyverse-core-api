import { getRequestServices } from '@/services'
import { CoreTypes } from '@craftyverse/types'
import type { FastifyReply, FastifyRequest } from 'fastify'
import createError from 'http-errors'

export const RegisterUserSchema: RouteSchema = {
  body: CoreTypes.auth.RegisterUserRequestSchema,
  description: 'Register user',
  tags: ['auth', 'user'],
  response: {
    200: CoreTypes.auth.RegisterUserReplySchema,
  },
}

export const RegisterUserRouteOptions = {
  config: {
    requiresAccessToken: true,
  },
  schema: RegisterUserSchema,
}

export const registerUserController = async (
  request: FastifyRequest<{
    Body: CoreTypes.auth.RegisterUserRequest
    Reply: CoreTypes.auth.RegisterUserReply
  }>,
  reply: FastifyReply,
) => {
  const { auth: authService, user: userService } = getRequestServices(request)

  const body = request.body
  const email = decodeURIComponent(body.email)
  const currentTime = new Date()

  const [existingDbUser, existingAuth0User] = await Promise.all([
    userService.findOneBy({ email }),
    authService.userExists(email),
  ])

  if (existingAuth0User || existingDbUser) {
    const message = `A user with ${body.email} already exists`
    request.log.error({ message, user_email: email })
    throw createError.BadRequest(message)
  }

  const dbUser = {
    firstName: body.firstName,
    lastName: body.lastName,
    email,
    status: 'unverified' as const,
  }

  await userService.createUser(dbUser)
  const response = await authService.registerUser({
    firstName: body.firstName,
    lastName: body.lastName,
    email,
    password: body.password,
  })

  const returnedOtp = await authService.sendVerificationEmail({
    email,
    firstName: body.firstName,
  })

  const updatedUser = await userService.updateByEmail(email, {
    auth0UserId: response?.user_id || null,
    otpHash: returnedOtp?.otpHash ?? '',
    otpHashExpiration: returnedOtp?.otpHashExpiration ?? '',
    otpAttempts: returnedOtp?.otpAttempts ?? 0,
    otpLastSentAt: currentTime.toISOString(),
    role: body.role,
  })

  // TODO: Enhancement: Trigger a event for user registration

  return reply.send(updatedUser)
}
