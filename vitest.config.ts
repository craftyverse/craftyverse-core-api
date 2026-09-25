import { defineConfig } from 'vitest/config'

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  'postgresql://craftyverse_test:craftyverse_test@localhost:5434/craftyverse_test'

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    clearMocks: true,
    env: {
      AUTH0_AUDIENCE: 'https://api.craftyverse.test',
      AUTH0_CLIENT_ID: 'test-client-id',
      AUTH0_CLIENT_SECRET: 'test-client-secret',
      AUTH0_DOMAIN: 'test.auth0.local',
      CORE_API_SERVICE_TOKEN: 'test-service-token',
      DATABASE_URL: testDatabaseUrl,
      NODE_CONFIG_ENV: 'local',
      SMTP_FROM: 'Craftyverse <noreply@example.com>',
      SMTP_HOST: 'smtp.example.com',
      SMTP_NAME: 'Craftyverse',
      SMTP_PASS: 'test-smtp-password',
      SMTP_USERNAME: 'test-smtp-user',
      AWS_ACCESS_KEY_ID: 'test-access-key',
      AWS_SECRET_ACCESS_KEY: 'test-secret-key',
      AWS_REGION: 'ap-southeast-2',
      AWS_ENDPOINT: 'http://localhost:4566',
      AWS_ASSETS_BUCKET: 'test-assets',
      AWS_KNOWLEDGE_BASE_BUCKET: 'test-knowledge-base',
      AWS_DOCUMENT_QUEUE: 'http://localhost:4566/000000000000/test-document-queue',
    },
    environment: 'node',
    fileParallelism: false,
    include: [
      'src/**/*.test.ts',
      'src/**/*.test.tsx',
      'test/**/*.test.ts',
      'test/**/*.test.tsx',
      'tests/**/*.test.ts',
      'tests/**/*.test.tsx',
    ],
    server: {
      deps: {
        inline: ['@craftyverse/types'],
      },
    },
    setupFiles: ['src/test/setup.ts'],
  },
})
