import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    clearMocks: true,
    environment: "node",
    include: ["src/**/*.test.ts", "test/**/*.test.ts", "tests/**/*.test.ts"],
  },
});
