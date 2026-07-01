import type { UserEntity } from '@/models/users.model'
import { createOtpRecord } from '@/plugins/auth/utils/otp'
import type { EmailServiceType } from '@/plugins/email/service'
import { OtpEmailTemplate } from '@/plugins/email/templates/OtpEmailTemplate/OtpEmailTemplate'
import { createEmailTemplateRenderer } from '@/plugins/email/utils/render-email-template'
import type { Management, ManagementClient } from 'auth0'
import type { FastifyBaseLogger } from 'fastify'
import createError from 'http-errors'

export type AuthServiceType = {
  userExists: (email: string) => Promise<boolean>
  registerUser: (params: {
    firstName: string
    lastName: string
    email: string
    password: string
  }) => Promise<Management.CreateUserResponseContent | undefined>
  sendVerificationEmail: (args: { email: string; firstName: string }) => Promise<Partial<UserEntity> | undefined>
}

export const createAuthService = (
  authClient: ManagementClient,
  logger: FastifyBaseLogger,
  emailService: EmailServiceType,
): AuthServiceType => {
  /**
   * Returns whether a user is registered with the configured identity provider.
   *
   * @param email - Email address to look up.
   * @returns `true` when the identity provider returns a matching user, otherwise `false`.
   */

  const userExists = async (email: string): Promise<boolean> => {
    const results = await authClient.users.listUsersByEmail({ email })

    if (!results || results.length == 0) {
      const message = 'User does not exist in Auth0'
      logger.warn({ message, email: email })
      return false
    }

    return true
  }

  /**
   * Registers a user with the configured identity provider.
   *
   * @param params - User registration details.
   * @param params.email - Email address for the new user.
   * @param params.password - Password for the new user.
   * @returns The created identity provider user.
   * @returns undefined when unable to create a user with the identity provider
   */
  const registerUser: AuthServiceType['registerUser'] = async (
    params,
  ): Promise<Management.CreateUserResponseContent | undefined> => {
    const response = await authClient.users.create({
      email: params.email,
      password: params.password,
      connection: 'Username-Password-Authentication',
    })

    if (!response) {
      const message = 'Failed to create user in Auth0'
      logger.error({ message, user_email: params.email })
      throw createError.BadRequest(message)
    }

    return response
  }

  const sendVerificationEmail = async (args: {
    email: string
    firstName: string
  }): Promise<Partial<UserEntity> | undefined> => {
    const otpRecord = createOtpRecord()
    const renderOtpEmailTemplate = createEmailTemplateRenderer({
      otp: OtpEmailTemplate,
    })

    const verifyUserEmail = await renderOtpEmailTemplate('otp', {
      userName: args.firstName,
      code: otpRecord.otp,
      expiresInMinutes: 10,
      redirectUrl: 'http://localhost:5173',
    })

    try {
      await emailService.sendEmail({
        to: args.email,
        subject: verifyUserEmail.subject,
        html: verifyUserEmail.html,
        text: verifyUserEmail.text,
      })

      return {
        otpHash: otpRecord.hashedOtp,
        otpHashExpiration: otpRecord.expiresAt.toISOString(),
        otpAttempts: otpRecord.attmepts,
      }
    } catch (error) {
      const message = 'Failed to send verification email'
      logger.error({ error, user_email: args.email }, message)
      throw createError.InternalServerError(message)
    }
  }

  return {
    userExists,
    registerUser,
    sendVerificationEmail,
  }
}
