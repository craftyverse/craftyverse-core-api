import type { ManagementClient } from 'auth0'
import type { FastifyBaseLogger } from 'fastify'

export const createAuthService = (authClient: ManagementClient, logger: FastifyBaseLogger) => {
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

  return {
    userExists,
  }
}

export type AuthService = ReturnType<typeof createAuthService>
