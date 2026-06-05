import { createApp } from '@/app'
import { config } from '@/config/env'

/**
 * Boots the API server using the configured Fastify app and port.
 *
 * Exits the process with a non-zero status when the server fails to listen.
 */
const startServer = async () => {
  const app = await createApp()

  app.log.info(
    `All env variables loaded for ${config.env.name} environment`,
  )

  try {
    await app.listen({ port: config.general.port, host: '::' })
    app.log.info(`Server listening on port ${config.general.port}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

startServer()
