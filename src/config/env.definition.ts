import type { ConfigType } from './env.types'

/**
 * Parses an optional port value from the environment.
 *
 * @param value - Raw `PORT` value. Defaults to `3000` when omitted.
 * @returns A valid TCP port number.
 * @throws When the provided port is not an integer between 1 and 65535.
 */
const parsePort = (value: string | undefined) => {
  const port = Number(value ?? 3000)

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT value: ${value}`)
  }

  return port
}

/**
 * Converts the raw config environment name into the supported config union.
 *
 * @param value - Raw `NODE_CONFIG_ENV` or `NODE_ENV` value.
 * @returns The validated config environment name.
 * @throws When the environment name is not `local`, `test`, `staging`, or `production`.
 */
const parseConfigEnvName = (value: string): ConfigType['env']['name'] => {
  if (value === 'local' || value === 'test' || value === 'staging' || value === 'production') {
    return value
  }

  throw new Error(`Invalid NODE_CONFIG_ENV: ${value}. Expected local, test, staging, or production.`)
}

/**
 * Reads and trims a required environment variable.
 *
 * @param key - Environment variable name to read from `process.env`.
 * @returns The trimmed environment variable value.
 * @throws When the environment variable is missing or empty.
 */
const requireEnv = (key: string): string => {
  const value = process.env[key]?.trim()

  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`)
  }

  return value
}

/**
 * Builds the application configuration from the selected environment and process variables.
 *
 * @param configEnvRaw - Raw config environment name to validate.
 * @returns The typed application configuration object.
 * @throws When the environment name, port, or any required environment variable is invalid.
 */
export const defineConfig = (configEnvRaw: string): ConfigType => {
  const configEnvName = parseConfigEnvName(configEnvRaw)
  const maxFileUploadSize = 150 * 1024 * 1024 // 150MB

  return {
    general: {
      port: parsePort(process.env.PORT),
      maxFileUploadSize,
    },
    env: {
      name: configEnvName,
    },
    db: {
      url: requireEnv('DATABASE_URL'),
    },
    security: {
      serviceToken: requireEnv('CORE_API_SERVICE_TOKEN'),
    },
    users: {
      auth0: {
        domain: requireEnv('AUTH0_DOMAIN'),
        clientId: requireEnv('AUTH0_CLIENT_ID'),
        clientSecret: requireEnv('AUTH0_CLIENT_SECRET'),
        audience: requireEnv('AUTH0_AUDIENCE'),
      },
    },
    services: {
      email: {
        host: requireEnv('SMTP_HOST'),
        port: 2525,
        username: requireEnv('SMTP_USERNAME'),
        password: requireEnv('SMTP_PASS'),
        secure: configEnvName === 'local' || configEnvName === 'test' ? false : true,
        from: requireEnv('SMTP_FROM'),
        name: requireEnv('SMTP_NAME'),
      },
      aws: {
        accessKeyId: requireEnv('AWS_ACCESS_KEY_ID'),
        secretKeyId: requireEnv('AWS_SECRET_ACCESS_KEY'),
        region: requireEnv('AWS_REGION'),
        endpoint: requireEnv('AWS_ENDPOINT'),
        s3: {
          knowledgeBase: {
            bucketName: requireEnv('AWS_KNOWLEDGE_BASE_BUCKET'),
          },
          assets: {
            bucketName: requireEnv('AWS_ASSETS_BUCKET'),
          },
        },
        sqs: {
          documentQueueUrl: requireEnv('AWS_DOCUMENT_QUEUE'),
        },
      },
    },
  }
}
