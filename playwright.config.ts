import { defineConfig, devices } from "@playwright/test";

// Runs against a production build (`npm run build` first). Port 3000 matches NEXT_PUBLIC_APP_URL and Neon Auth's trusted origin.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure", locale: "mn-MN" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: "npx next start -p 3000", url: "http://localhost:3000", reuseExistingServer: false, timeout: 120_000 },
});
