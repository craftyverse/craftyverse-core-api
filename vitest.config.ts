import { defineConfig } from 'vitest/config'

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  'postgresql://tonyli@localhost:5432/craftyverse_test'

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
