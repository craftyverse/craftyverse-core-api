import { createApp } from '@/app'
import { config } from '@/config/env'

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
