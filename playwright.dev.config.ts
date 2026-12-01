import { defineConfig, devices } from "@playwright/test";

const port = process.env.PORT || "18888";

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["seo.spec.ts", "tutorial-highlighting.spec.ts"],
  outputDir: "test-results/dev-seo",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${port}/`,
    trace: "retain-on-failure",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/`,
    timeout: 5 * 60 * 1000,
    reuseExistingServer: false,
  },
});
