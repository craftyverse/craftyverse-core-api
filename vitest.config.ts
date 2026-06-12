import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    clearMocks: true,
    env: {
      AUTH0_CLIENT_ID: 'test-client-id',
      AUTH0_CLIENT_SECRET: 'test-client-secret',
      AUTH0_DOMAIN: 'test.auth0.local',
      CORE_API_SERVICE_TOKEN: 'test-service-token',
      NODE_CONFIG_ENV: 'local',
    },
    environment: 'node',
    include: ['src/**/*.test.ts', 'test/**/*.test.ts', 'tests/**/*.test.ts'],
    server: {
      deps: {
        inline: ['@craftyverse/types'],
      },
    },
    setupFiles: ['src/test/setup.ts'],
  },
})
