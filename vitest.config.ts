import { defineConfig } from "vitest/config";
import { existsSync } from "node:fs";
import path from "node:path";

// Integration tests read DIRECT_URL from .env.local and skip themselves when it is absent.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
  },
  resolve: { alias: { "@": path.resolve(__dirname) } },
});
