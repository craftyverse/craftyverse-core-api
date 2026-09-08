import { userRepository } from '@/models/repositories'
import { UserEntity } from '@/models/users.model'
import type { FastifyBaseLogger } from 'fastify'
import createError from 'http-errors'

export type UserServiceType = {
  /**
   * Creates and persists a user when no user exists for the supplied email.
   *
   * @param params - User details to persist.
   * @param params.firstName - User's first name.
   * @param params.lastName - User's last name.
   * @param params.email - User's email address.
   * @param params.status - Verified user or not.
   * @returns The persisted user.
   * @throws BadRequest when the email is already registered.
   * @throws InternalServerError when persistence does not return a saved user.
   */
  createUser: (params: {
    firstName: string
    lastName: string
    email: string
    status: 'verified' | 'unverified'
  }) => Promise<UserEntity>

  /**
   * Finds a persisted user by email address.
   *
   * @param email - Email address to look up.
   * @returns The matching user, or `null` when no user exists for the email.
   */
  findOneBy: (identifier: { email: string } | { auth0UserId: string }) => Promise<UserEntity | null>

  /**
   * Updates a persisted user by email address.
   *
   * @param email - Email address for the user to update.
   * @param fields - User fields to merge into the persisted user.
   * @returns The updated persisted user.
   * @throws NotFound when no user exists for the email.
   */
  updateByEmail: (email: string, fields: Partial<UserEntity>) => Promise<UserEntity>
}

/**
 * Builds the user service backed by the configured user repository.
 *
 * @param logger - Logger used for duplicate-user, missing-user, and persistence-failure events.
 * @returns User service methods for creating users and looking them up by email.
 */
export const createUserService = (logger: FastifyBaseLogger): UserServiceType => {
  const createUser: UserServiceType['createUser'] = async (params): Promise<UserEntity> => {
    const existingUser = await findOneBy({ email: params.email })

    if (existingUser) {
      const message = 'User already exists'
      logger.warn({ message, email: params.email })
      throw createError.BadRequest(message)
    }

    const user = userRepository.create({ ...params })
    const response = await userRepository.save(user)

    if (!response) {
      const message = 'save user to db unsuccessful'
      logger.error({ message, email: params.email })
      throw createError.InternalServerError(message)
    }

    return response
  }

  /**
   * Finds a persisted user by email address.
   *
   * @param email - Email address to look up.
   * @returns The matching user, or `null` when no user exists for the email.
   */
  const findOneBy: UserServiceType['findOneBy'] = async (identifier) => {
    const user = await userRepository.findOne({ where: identifier })

    if (!user) {
      const message = 'User not found'
      logger.warn({ message, identifier })
      return null
    }

    return user
  }

  const updateByEmail: UserServiceType['updateByEmail'] = async (email, fields) => {
    const existingUser = await findOneBy({ email })

    if (!existingUser) {
      const message = `User: ${email} was not found`
      logger.error({ message, email })
      throw createError.NotFound(message)
    }

    const updatedUser = userRepository.merge(existingUser, fields)

    return userRepository.save(updatedUser)
  }

  return {
    createUser,
    findOneBy,
    updateByEmail,
  }
}
