import type { ConfigType } from './env.types'

const parsePort = (value: string | undefined) => {
  const port = Number(value ?? 3000)

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT value: ${value}`)
  }

  return port
}

const parseConfigEnvName = (value: string): ConfigType['env']['name'] => {
  if (value === 'local' || value === 'staging' || value === 'production') {
    return value
  }

  throw new Error(`Invalid NODE_CONFIG_ENV: ${value}. Expected local, staging, or production.`)
}

const requireEnv = (key: string): string => {
  const value = process.env[key]?.trim()

  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`)
  }

  return value
}

export const defineConfig = (configEnvRaw: string): ConfigType => {
  const configEnvName = parseConfigEnvName(configEnvRaw)

  return {
    general: {
      port: parsePort(process.env.PORT),
    },
    env: {
      name: configEnvName,
    },
    users: {
      auth0: {
        domain: requireEnv('AUTH0_DOMAIN'),
        clientId: requireEnv('AUTH0_CLIENT_ID'),
        clientSecret: requireEnv('AUTH0_CLIENT_SECRET'),
      },
    },
  }
}
