import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  expect: { timeout: 15000 },
  use: {
    baseURL: "http://127.0.0.1:3180",
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
    viewport: { width: 1365, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm start --hostname 127.0.0.1 --port 3180",
    url: "http://127.0.0.1:3180/login",
    reuseExistingServer: !process.env.CI,
    timeout: 90000,
  },
});
