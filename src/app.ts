import { config } from '@/config/env'
import { AppDataSource } from '@/db/data-source'
import accessTokenRouteLogging from '@/plugins/auth/hooks/auth.hook'
import { buildAuthService } from '@/plugins/auth/service'
import type { AuthService } from '@/plugins/auth/service/auth.service'
import AutoLoad from '@fastify/autoload'
import fastifyCookie from '@fastify/cookie'
import cors from '@fastify/cors'
import fastify, { type FastifyBaseLogger, type FastifyServerOptions } from 'fastify'
import { fileURLToPath } from 'node:url'
import { join } from 'path'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

export type ServiceFactories = {
  auth: (logger: FastifyBaseLogger) => AuthService
}

type CreateAppOptions = FastifyServerOptions & {
  services?: Partial<ServiceFactories>
  connectDatabase?: boolean
}

/**
 * Creates and configures the Fastify application instance.
 *
 * Registers shared middleware and autoloads feature plugins from the plugins directory.
 *
 * @returns A configured Fastify application ready to listen or be injected in tests.
 */
export const createApp = async (options: CreateAppOptions = {}) => {
  const {
    connectDatabase = process.env.NODE_ENV !== 'test',
    services: serviceOverrides = {},
    ...fastifyOptions
  } = options
  const services: ServiceFactories = {
    auth: buildAuthService,
    ...serviceOverrides,
  }

  const app = fastify({
    bodyLimit: 2 * 1024 * 1024,
    logger: true,
    ...fastifyOptions,
  })

  app.register(cors, {
    origin: true,
    credentials: true,
  })

  app.register(fastifyCookie)
  app.register(accessTokenRouteLogging, {
    serviceToken: config.security.serviceToken,
  })
  app.decorate('services', services)

  if (connectDatabase) {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize()
      app.log.info('Database successfully connected')

      app.addHook('onClose', async () => {
        if (AppDataSource.isInitialized) {
          await AppDataSource.destroy()
        }
      })
    }
  }

  /** AutoLoad **/
  // Do not touch the following lines
  // This loads all plugins defined in the plugins directory.
  await app.register(AutoLoad, {
    dir: join(__dirname, 'plugins'),
    dirNameRoutePrefix: false,
    ignorePattern: /(\(no-autoload\)(\/|$)|\.test\.(ts|js)x?$)/,
  })

  return app
}
