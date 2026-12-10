import { defineConfig, devices } from "@playwright/test";

// The tests run against the production build, on a port of their own. A
// development server that is already running is never tested by mistake and
// never gets in the way.
const port = "3100";
const baseURL = `http://localhost:${port}`;

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./e2e",
  // Only *.spec.ts is a Playwright test; *.test.ts(x) belongs to Vitest.
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  // A `test.only` left in the code fails CI instead of hiding other tests.
  forbidOnly: isCI,
  // No retries: a test that passes only on the second run is a defect.
  retries: 0,
  reporter: [[isCI ? "github" : "list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    // Kept only for a failed test, in test-results/ and in the report.
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    // The WebKit build of Playwright is close to Safari but is not Safari.
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    // The app is built first, every time, so the tests never see an old
    // build.
    command: "npm run build && npm run start",
    env: { PORT: port },
    url: baseURL,
    // Playwright starts the server and stops it; it never uses one that is
    // already running. A busy port is an error.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
