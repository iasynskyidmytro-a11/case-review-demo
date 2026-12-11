import { defineConfig, devices } from "@playwright/test";

// A port of its own: a development server that is already running is never
// tested by mistake and never gets in the way.
const port = "3100";
const baseURL = `http://localhost:${port}`;

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./e2e",
  // *.test.ts(x) belongs to Vitest.
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: isCI,
  // A test that passes only on the second run is a defect.
  retries: 0,
  reporter: [[isCI ? "github" : "list"], ["html", { open: "never" }]],
  use: {
    baseURL,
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
    // Built first, every time, so the tests never see an old build.
    command: "npm run build && npm run start",
    // Made-up values for this test server only. All seven settings are named,
    // the empty ones too: Next.js does not take a setting that is already in
    // the environment from a local .env file.
    env: {
      PORT: port,
      BETTER_AUTH_SECRET: "e2e-test-only-secret-0123456789-abcdefghijklmnop",
      BETTER_AUTH_URL: baseURL,
      MICROSOFT_CLIENT_ID: "e2e-test-only-client-id",
      MICROSOFT_CLIENT_SECRET: "e2e-test-only-client-secret",
      DEMO_USER_ENABLED: "true",
      TRUSTED_IP_HEADER: "",
      API_BASE_URL: "",
    },
    url: baseURL,
    // A server that is already running could hold an old build.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
