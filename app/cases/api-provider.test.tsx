// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiProvider } from "@/app/cases/api-provider";
import { QueryProvider } from "@/app/cases/query-provider";
import { DemoControls } from "@/features/demo-controls/demo-controls";
import type { ApiClient } from "@/lib/api/client";
import { useApiClient } from "@/lib/api/provider";
import { DEMO_CASE } from "@/lib/demo-data/fixtures";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";

const fetchOfTheBrowser = vi.fn<typeof fetch>();
const storageOfTheBrowser = Object.getOwnPropertyDescriptor(
  globalThis,
  "sessionStorage",
);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchOfTheBrowser);
});

afterEach(() => {
  if (storageOfTheBrowser !== undefined) {
    Object.defineProperty(globalThis, "sessionStorage", storageOfTheBrowser);
  }
  vi.useRealTimers();
});

function show(apiBaseUrl: string | undefined) {
  const seen: ApiClient[] = [];
  function Probe() {
    seen.push(useApiClient());
    return null;
  }
  // A new element every time, so that React renders it again.
  const page = () => (
    <QueryProvider>
      <ApiProvider
        apiBaseUrl={apiBaseUrl}
        sessionMark="session-one"
        signedInUser={null}
      >
        <Probe />
        <DemoControls />
      </ApiProvider>
    </QueryProvider>
  );
  const shown = render(page());
  shown.rerender(page());
  return seen;
}

it("sends the requests to the address of an API when one is set, and opens no demo data", async () => {
  fetchOfTheBrowser.mockResolvedValue(Response.json(DEMO_CASE));

  const seen = show("https://api.example/v1");
  const found = await seen[0].getCase("demo");

  expect(new Set(seen).size).toBe(1);
  expect(found).toMatchObject({ status: 200, data: DEMO_CASE });
  expect(fetchOfTheBrowser).toHaveBeenCalledTimes(1);
  expect(fetchOfTheBrowser.mock.calls[0][0]).toMatchObject({
    method: "GET",
    url: "https://api.example/v1/cases/demo",
  });
  expect(sessionStorage).toHaveLength(0);
  expect(screen.queryByRole("button", { name: "Demo controls" })).toBeNull();
});

// The only test here that opens the mock: a page keeps one for its lifetime.
it("lets the mock of the demo answer when no address is set, and asks no server", async () => {
  const seen = show(undefined);
  const asked = seen[0].getCase("demo");
  await vi.advanceTimersByTimeAsync(MOCK_TIMING.answerMs);

  expect(new Set(seen).size).toBe(1);
  expect(await asked).toMatchObject({ status: 200, data: DEMO_CASE });
  expect(fetchOfTheBrowser).not.toHaveBeenCalled();
  expect(sessionStorage).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Demo controls" })).toBeVisible();
});

it("lets the user sign out of a page on which the demo cannot start", async () => {
  vi.resetModules();
  const { ApiProvider: FreshApiProvider } = await import(
    "@/app/cases/api-provider"
  );
  const { SignedInUser } = await import("@/features/sign-in/signed-in-user");
  const assign = vi.fn<(url: string) => void>();
  // The client of the sign-in library reads the address of the page, and so
  // does the picture of the brand.
  const { origin, href } = window.location;
  vi.stubGlobal("location", { origin, href, assign });
  fetchOfTheBrowser.mockResolvedValue(Response.json({ success: true }));
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get() {
      throw new DOMException("Refused.", "SecurityError");
    },
  });

  render(
    <FreshApiProvider
      apiBaseUrl={undefined}
      sessionMark="session-one"
      signedInUser={<SignedInUser name="Alex Example" />}
    >
      <p>The case</p>
    </FreshApiProvider>,
  );
  const shown = {
    heading: screen.getByRole("heading", { level: 1 }).textContent,
    user: screen.getByText("Alex Example").textContent,
    tryAgain: screen.getAllByRole("button", { name: "Try again" }).length,
    theCase: screen.queryAllByText("The case").length,
  };
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50);
  });

  expect(shown).toEqual({
    heading: "The demo cannot start",
    user: "Signed in as Alex Example",
    tryAgain: 1,
    theCase: 0,
  });
  expect(assign).toHaveBeenCalledWith("/sign-in");
});
