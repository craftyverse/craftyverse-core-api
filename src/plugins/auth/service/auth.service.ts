import { config } from '@/config/env'
import type { UserEntity } from '@/models/users.model'
import { createOtpRecord, hashOtp } from '@/plugins/auth/utils/otp'
import type { EmailServiceType } from '@/plugins/email/service'
import { OtpEmailTemplate } from '@/plugins/email/templates/OtpEmailTemplate/OtpEmailTemplate'
import { createEmailTemplateRenderer } from '@/plugins/email/utils/render-email-template'
import type { AuthenticationClient, Management, ManagementClient } from 'auth0'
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
  verifyUser: (args: {
    user: UserEntity
    otp: string
  }) => Promise<{ verified: boolean; updates?: Partial<UserEntity>; failedReason?: string }>
  login: (args: {
    email: string
    password: string
  }) => Promise<{ accessToken?: string; refreshToken?: string; tokenType?: string; idToken?: string }>
}

export const createAuthService = (
  managementClient: ManagementClient,
  authenticationClient: AuthenticationClient,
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
    const results = await managementClient.users.listUsersByEmail({ email })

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
    const response = await managementClient.users.create({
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

  /**
   * Verifies a user's submitted one-time code against the stored OTP hash.
   *
   * @param args - Verification details.
   * @param args.user - User record containing the current verification state and OTP fields.
   * @param args.otp - One-time code submitted by the user.
   * @returns Verification result with fields that should be persisted to the user record.
   * @throws Conflict when the user is already verified.
   * @throws BadRequest when the user has no active OTP.
   * @throws Gone when the stored OTP has expired.
   * @throws TooManyRequests when the user has exceeded the maximum OTP attempts.
   */
  const verifyUser: AuthServiceType['verifyUser'] = async (args: {
    user: UserEntity
    otp: string
  }): Promise<{ verified: boolean; updates?: Partial<UserEntity>; failedReason?: string }> => {
    const userEmail = args.user.email
    const currentTime = new Date()
    // Step 1: if user,status === 'verified', throw error
    if (args.user.status === 'verified') {
      const message = `You are already verified`
      logger.error({ user_email: userEmail }, message)
      throw createError.Conflict(message)
    }

    // Step 2: user.otpHash is missing, throw error
    if (!args.user.otpHash || !args.user.otpHashExpiration) {
      const message = `Your one time code is missing`
      logger.error({ user_email: userEmail }, message)
      throw createError.BadRequest(message)
    }
    // Step 3: if user.otpHashExpiration has expired, throw error
    if (new Date(args.user.otpHashExpiration) < currentTime) {
      const message = 'your code has expired'
      logger.error({ user_email: userEmail }, message)
      throw createError.Gone(message)
    }
    // Step 4: if user.otpAttempts >= 5, throw error
    if (args.user.otpAttempts >= 5) {
      const message = 'You have exceeded the maximum number of attempts'
      logger.error({ user_email: userEmail }, message)
      throw createError.TooManyRequests(message)
    }
    // Step 5: hash submitted Otp and check with db record
    const otpHash = hashOtp(args.otp)
    // Step 6: if otp does not match: return return with {otpAttempts: user.otpattempts + 1}
    if (otpHash !== args.user.otpHash) {
      return {
        verified: false,
        failedReason: 'provided otp does not match the recorded otp',
        updates: { otpAttempts: args.user.otpAttempts + 1 },
      }
    } else {
      // Step 7: if otp matches: return updated fields
      if (!args.user.auth0UserId) {
        const message = 'Auth0 user ID is missing'
        logger.error({ user_email: userEmail }, message)
        throw createError.BadRequest(message)
      }

      await managementClient.users.update(args.user.auth0UserId, {
        email_verified: true,
      })

      return {
        verified: true,
        updates: {
          status: 'verified',
          otpHash: null,
          otpHashExpiration: null,
          otpAttempts: args.user.otpAttempts + 1,
        },
      }
    }
  }

  const login: AuthServiceType['login'] = async (args: { email: string; password: string }) => {
    const response = await authenticationClient.oauth
      .passwordGrant({
        username: args.email,
        password: args.password,
        audience: config.users.auth0.audience,
        scope: `offline_access openid profile email`,
      })
      .catch((error: unknown) => {
        if (error && typeof error === 'object' && 'code' in error && error.code === 'ERR_JWKS_TIMEOUT') {
          logger.error({ err: error, auth0Domain: config.users.auth0.domain }, 'Auth0 signing-key request timed out')
          throw createError.ServiceUnavailable('Authentication is temporarily unavailable. Please try again.')
        }

        throw error
      })

    if (!response) {
      throw createError.InternalServerError('We cannot log you in')
    }

    if ([401, 403].includes(response.status)) {
      throw createError.Unauthorized('Invalid email and password')
    }

    return {
      idToken: response.data.id_token || '',
      accessToken: response.data.access_token,
      refreshToken: response.data.refresh_token || '',
      tokenType: response.data.token_type,
    }
  }

  return {
    login,
    userExists,
    registerUser,
    sendVerificationEmail,
    verifyUser,
  }
}
