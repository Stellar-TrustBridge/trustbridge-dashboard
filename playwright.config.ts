import { defineConfig, devices } from "@playwright/test";

process.env.NEXTAUTH_SECRET ??= "trustbridge-e2e-secret";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      ...process.env,
      DATABASE_URL:
        process.env.DATABASE_URL ??
        "postgresql://e2e:e2e@127.0.0.1:5432/e2e",
      NEXTAUTH_URL: "http://127.0.0.1:3000",
      NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET ?? "trustbridge-e2e-secret",
      GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID ?? "e2e-client",
      GITHUB_CLIENT_SECRET:
        process.env.GITHUB_CLIENT_SECRET ?? "e2e-secret",
    },
  },
});
