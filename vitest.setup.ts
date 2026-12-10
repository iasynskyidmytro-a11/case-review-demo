import { afterEach, vi } from "vitest";

// Next.js resolves `server-only` by itself; no such package is installed.
vi.mock("server-only", () => ({}));

// A Node.js test loads neither React nor Testing Library.
if (typeof document !== "undefined") {
  await import("@testing-library/jest-dom/vitest");
  const { cleanup } = await import("@testing-library/react");

  // Testing Library cleans up by itself only where `afterEach` is a global,
  // and jsdom keeps both storages for the whole file.
  afterEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
  });
}
