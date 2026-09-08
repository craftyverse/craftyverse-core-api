import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    clearMocks: true,
    environment: 'node',
    include: ['src/**/*.unit.test.ts'],
    server: { deps: { inline: ['@craftyverse/types'] } },
  },
})
