import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// Tests talk to the database directly for setup, checks and cleanup.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  // The hosted database is ~700 ms per query from here, so a server action can take several seconds.
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://localhost:3100", trace: "retain-on-failure", actionTimeout: 15_000, navigationTimeout: 30_000,
    // A pretend camera, so the scanner and photo capture can run without hardware.
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
    permissions: ["camera"],
  },
  webServer: { command: "pnpm dev -p 3100", url: "http://localhost:3100/login", reuseExistingServer: true, timeout: 120_000 },
});
