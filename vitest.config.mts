import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // Tests never touch the real database: modules that use it are mocked.
    env: { DATABASE_URL: "postgresql://test:test@localhost:5432/test" },
  },
});
