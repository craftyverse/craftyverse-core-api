import { defineConfig } from '@/config/env.definition'
import { ConfigSchema } from '@/config/env.types'
import { Value } from '@sinclair/typebox/value'
import dotenv from 'dotenv'
import { existsSync } from 'node:fs'
import path from 'node:path'

const configEnvRaw = process.env.NODE_CONFIG_ENV ?? process.env.NODE_ENV ?? 'local'

/**
 * Loads a dotenv file into `process.env` when it exists in the current working directory.
 *
 * @param fileName - Dotenv file name relative to the process working directory.
 */
const loadEnvFile = (fileName: string) => {
  const envPath = path.resolve(process.cwd(), fileName)

  if (existsSync(envPath)) {
    dotenv.config({ path: envPath, quiet: true })
  }
}

loadEnvFile(`.env.${configEnvRaw}`)
loadEnvFile('.env')

const parsedConfig = defineConfig(configEnvRaw)

if (!Value.Check(ConfigSchema, parsedConfig)) {
  const errors = [...Value.Errors(ConfigSchema, parsedConfig)]

  throw new Error(
    `Invalid environment configuration:\n${errors.map((error) => `  - ${error.path}: ${error.message}`).join('\n')}`,
  )
}

export const config = parsedConfig
