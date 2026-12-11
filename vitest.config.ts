import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import path from "node:path";

export default defineConfig(({ mode }) => ({
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    environment: "node",
    // Integration tests read DIRECT_URL from .env.local and skip themselves when it is absent.
    env: loadEnv(mode, process.cwd(), ""),
    testTimeout: 30_000,
  },
  resolve: { alias: { "@": path.resolve(__dirname) } },
}));
