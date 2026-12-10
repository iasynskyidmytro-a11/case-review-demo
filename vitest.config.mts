import { defineConfig } from "vitest/config";

export default defineConfig({
  // The `@/*` alias is read from tsconfig.json, so it is written once.
  resolve: { tsconfigPaths: true },
  test: {
    // Tests run in Node.js. A test of a component or of a browser API asks
    // for a DOM with `// @vitest-environment jsdom` as its first line, so
    // server code is never tested with a `window` that it does not have.
    environment: "node",
    // Unit and component tests sit beside the code as *.test.ts(x).
    // The end-to-end tests in e2e/ are *.spec.ts and belong to Playwright.
    include: ["**/*.test.{ts,tsx}"],
    exclude: ["node_modules/**", ".next/**", "e2e/**"],
    setupFiles: ["./vitest.setup.ts"],
    // Nothing leaks from one test into the next: mocks get their original
    // behaviour back, and changed globals and environment values are undone.
    mockReset: true,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: [
        "app/**/*.{ts,tsx}",
        "components/**/*.{ts,tsx}",
        "features/**/*.{ts,tsx}",
        "lib/**/*.{ts,tsx}",
      ],
      exclude: ["**/*.test.{ts,tsx}"],
    },
  },
});
