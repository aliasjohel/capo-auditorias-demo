import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/v2-browser",
  outputDir: "test-results-v2",
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:4175",
    channel: "msedge",
    headless: true,
    viewport: { width: 1440, height: 1000 },
  },
  webServer: {
    command: "npm run dev:v2 -- --port 4175 --strictPort",
    url: "http://127.0.0.1:4175",
    env: {
      VITE_CAPO_PUBLISHABLE_KEY: "sb_publishable_synthetic_local_tests_only",
    },
    reuseExistingServer: false,
  },
  reporter: "list",
});
