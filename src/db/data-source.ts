import dotenv from 'dotenv'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DataSource } from 'typeorm'

const configEnvRaw = process.env.NODE_CONFIG_ENV ?? process.env.NODE_ENV ?? 'local'

const loadEnvFile = (fileName: string) => {
  const envPath = path.resolve(process.cwd(), fileName)

  if (existsSync(envPath)) {
    dotenv.config({ path: envPath, quiet: true })
  }
}

loadEnvFile(`.env.${configEnvRaw}`)
loadEnvFile('.env')

const databaseUrl = process.env.DATABASE_URL?.trim()
const dataSourcePath = fileURLToPath(import.meta.url)
const dataSourceDirectory = path.dirname(dataSourcePath)
const sourceExtension = path.extname(dataSourcePath) === '.ts' ? 'ts' : 'js'

if (!databaseUrl) {
  throw new Error('Missing required environment variable: DATABASE_URL')
}

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: databaseUrl,
  entities: [path.resolve(dataSourceDirectory, `../**/*.model.${sourceExtension}`)],
  migrations: [path.resolve(dataSourceDirectory, `migrations/*.${sourceExtension}`)],
  migrationsTransactionMode: 'each',
  synchronize: false,
})
