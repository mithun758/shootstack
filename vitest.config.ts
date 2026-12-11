import { defineConfig } from "vitest/config";
import { existsSync } from "node:fs";
import path from "node:path";

// Integration tests read DIRECT_URL from .env.local and skip themselves when it is absent.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    environment: "node",
    // Several tests walk a whole booking against the hosted database (~700 ms a query), so they need room.
    testTimeout: 240_000,
    hookTimeout: 120_000,
  },
  resolve: { alias: { "@": path.resolve(__dirname) } },
});
