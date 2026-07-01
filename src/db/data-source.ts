import dotenv from 'dotenv'
import { existsSync } from 'node:fs'
import path from 'node:path'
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

if (!databaseUrl) {
  throw new Error('Missing required environment variable: DATABASE_URL')
}

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: databaseUrl,
  entities: [path.resolve(process.cwd(), 'src/**/*.model.ts')],
  migrations: [path.resolve(process.cwd(), 'src/db/migrations/*.ts')],
  synchronize: false,
})
