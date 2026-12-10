import { afterEach } from "vitest";

// This file runs before every test file, in Node.js and in jsdom. The DOM
// part is loaded only where a DOM exists, so a Node.js test does not load
// React or Testing Library.
if (typeof document !== "undefined") {
  await import("@testing-library/jest-dom/vitest");
  const { cleanup } = await import("@testing-library/react");

  // Testing Library cleans up by itself only where `afterEach` is a global.
  // Here the test functions are imported, so without this call the page of
  // one test stays in the document for the next. jsdom keeps the two
  // storages for the whole file, so they are emptied here as well.
  afterEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
  });
}
