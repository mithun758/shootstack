import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// Tests talk to the database directly for setup, checks and cleanup.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  webServer: { command: "pnpm dev -p 3100", url: "http://localhost:3100/login", reuseExistingServer: true, timeout: 120_000 },
});
