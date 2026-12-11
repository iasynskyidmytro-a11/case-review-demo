// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, useEffect } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiClient } from "@/lib/api/client";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";
import { outcomeOf } from "@/lib/mock-api/test-kit";

const MINUTE = 60_000;
const ABORTED = { name: "AbortError" };
const CANNOT_START = { level: 1, name: "The demo cannot start" };

const assign = vi.fn<(url: string) => void>();
const stops: (() => void)[] = [];
const storageOfTheBrowser = Object.getOwnPropertyDescriptor(
  globalThis,
  "sessionStorage",
);

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-02T09:00:00Z"));
  // The picture of the brand is checked against the address of the page.
  const { origin, href } = window.location;
  vi.stubGlobal("location", { origin, href, assign });
});

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  if (storageOfTheBrowser !== undefined) {
    Object.defineProperty(globalThis, "sessionStorage", storageOfTheBrowser);
  }
  vi.useRealTimers();
});

function giveTheBrowser(storage: () => Storage | null): void {
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get: storage,
  });
}

// A page load: the modules, and with them what the page keeps in memory,
// start again. The session storage stays, as it does in a tab.
async function loadModules() {
  vi.resetModules();
  const { MockApiProvider } = await import("@/lib/mock-api/provider");
  const { useApiClient } = await import("@/lib/api/provider");
  const { endSession, watchSessionEnd } = await import(
    "@/lib/auth/session-end"
  );
  return { MockApiProvider, useApiClient, endSession, watchSessionEnd };
}

async function loadPage(sessionMark = "session-one") {
  const modules = await loadModules();
  const { MockApiProvider, useApiClient } = modules;
  const seen: ApiClient[] = [];
  function Probe() {
    seen.push(useApiClient());
    return <h1 tabIndex={-1}>The case</h1>;
  }
  // A new element every time, so that React renders it again.
  const page = () => (
    <StrictMode>
      <MockApiProvider
        sessionMark={sessionMark}
        signedInUser={<button type="button">Sign out</button>}
      >
        <Probe />
      </MockApiProvider>
    </StrictMode>
  );
  const shown = render(page());
  return { ...modules, api: seen[0], seen, page, shown };
}

async function answered<T>(pending: Promise<T>): Promise<T> {
  await vi.advanceTimersByTimeAsync(MOCK_TIMING.answerMs);
  return pending;
}

async function accept(api: ApiClient, pointId: string) {
  const saved = await answered(
    api.putReviewPointDecision("demo", pointId, { outcome: "accepted" }),
  );
  expect(saved.status).toBe(200);
}

async function decidedPoints(api: ApiClient): Promise<string[]> {
  const list = await answered(api.listReviewPoints("demo"));
  if (list.status !== 200) throw new Error("The list was expected.");
  return list.data
    .filter((point) => point.decision !== null)
    .map((point) => point.id);
}

describe("the client of the page", () => {
  it("is answered by the mock, from the session storage", async () => {
    const { api } = await loadPage();

    const found = await answered(api.getCase("demo"));
    await accept(api, "rp-1");

    expect(found.status).toBe(200);
    expect(await decidedPoints(api)).toEqual(["rp-1"]);
    expect(sessionStorage).toHaveLength(1);
  });

  it("stays the same across renders, a remount and the double run of Strict Mode, and nothing is removed", async () => {
    const { api, seen, page, shown } = await loadPage();
    await accept(api, "rp-1");

    shown.rerender(page());
    shown.unmount();
    render(page());

    expect(seen.length).toBeGreaterThanOrEqual(6);
    expect(new Set(seen).size).toBe(1);
    expect(await decidedPoints(api)).toEqual(["rp-1"]);
  });

  it("keeps the work across a reload, and starts again for another session", async () => {
    const first = await loadPage("session-one");
    await accept(first.api, "rp-1");
    first.shown.unmount();

    const reloaded = await loadPage("session-one");
    const kept = await decidedPoints(reloaded.api);
    reloaded.shown.unmount();
    const next = await loadPage("session-two");

    expect(reloaded.api).not.toBe(first.api);
    expect(kept).toEqual(["rp-1"]);
    expect(await decidedPoints(next.api)).toEqual([]);
  });
});

describe("the start of the mock", () => {
  it("does nothing while the page is only rendered: the session storage is not touched", async () => {
    const { MockApiProvider, useApiClient } = await loadModules();
    sessionStorage.setItem("left-by-another-page", "kept");
    function Probe() {
      useApiClient();
      return <p>The case</p>;
    }

    const html = renderToString(
      <MockApiProvider sessionMark="session-one" signedInUser={null}>
        <Probe />
      </MockApiProvider>,
    );

    expect(html).toContain("The case");
    expect(Object.keys(sessionStorage)).toEqual(["left-by-another-page"]);
  });

  it("comes before the first request, also one that a part of the page sends from its own effect", async () => {
    const { MockApiProvider, useApiClient } = await loadModules();
    const answers: unknown[] = [];
    const storedWhenAsked: number[] = [];
    function Asking() {
      const api = useApiClient();
      // Runs before the effect of the provider above it.
      useEffect(() => {
        void outcomeOf(api.getCase("demo")).then((answer) =>
          answers.push(answer),
        );
        storedWhenAsked.push(sessionStorage.length);
      }, [api]);
      return null;
    }

    render(
      <MockApiProvider sessionMark="session-one" signedInUser={null}>
        <Asking />
      </MockApiProvider>,
    );
    await vi.advanceTimersByTimeAsync(MOCK_TIMING.answerMs);

    expect(storedWhenAsked).toEqual([1]);
    expect(answers).toEqual([expect.objectContaining({ status: 200 })]);
    expect(sessionStorage).toHaveLength(1);
  });
});

describe("a browser that refuses the session storage", () => {
  const refused = () => new DOMException("Refused.", "SecurityError");
  const full: Storage = {
    length: 0,
    clear: () => undefined,
    getItem: () => null,
    key: () => null,
    removeItem: () => undefined,
    setItem() {
      throw new DOMException("Full.", "QuotaExceededError");
    },
  };

  it.each<[string, () => Storage | null]>([
    [
      "when the page asks for it",
      () => {
        throw refused();
      },
    ],
    ["by giving none", () => null],
    ["at the first write", () => full],
  ])(
    "is told to the user %s, with a way to try again and to sign out, and the demo starts when the storage is given",
    async (_case, storage) => {
      giveTheBrowser(storage);
      const { api, seen } = await loadPage();

      const failed = await outcomeOf(api.getCase("demo"));

      // It got no answer: what the browser said was thrown.
      expect(["SecurityError", "InvalidStateError"]).toContain(
        (failed as DOMException).name,
      );
      expect(screen.getByRole("heading", CANNOT_START)).toBeVisible();
      expect(screen.getByRole("alert")).toHaveTextContent(
        "the browser does not let this page use it",
      );
      expect(screen.getByRole("button", { name: "Sign out" })).toBeVisible();
      expect(screen.queryByText("The case")).toBeNull();
      expect(screen.getByRole("status")).toBeEmptyDOMElement();

      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      const stillRefused = screen.queryAllByRole(
        "heading",
        CANNOT_START,
      ).length;
      if (storageOfTheBrowser !== undefined) {
        Object.defineProperty(
          globalThis,
          "sessionStorage",
          storageOfTheBrowser,
        );
      }
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));

      expect(stillRefused).toBe(1);
      expect(screen.queryByRole("heading", CANNOT_START)).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByText("The case")).toBeVisible();
      expect(screen.getByText("The case")).toHaveFocus();
      expect(screen.getByRole("status")).toHaveTextContent(
        "The demo has started.",
      );
      expect(seen.at(-1)).toBe(api);
      expect(await answered(api.getCase("demo"))).toMatchObject({
        status: 200,
      });
      expect(sessionStorage).toHaveLength(1);
    },
  );
});

describe("the end of the session", () => {
  it("closes the mock: what is running is cancelled, the data is removed and a later request is refused", async () => {
    const { api, endSession } = await loadPage();
    await accept(api, "rp-1");
    const running = outcomeOf(
      api.putReviewPointDecision("demo", "rp-2", { outcome: "rejected" }),
    );

    endSession();

    expect(await running).toMatchObject(ABORTED);
    expect(sessionStorage).toHaveLength(0);
    expect(await outcomeOf(api.getCase("demo"))).toMatchObject(ABORTED);
    expect(sessionStorage).toHaveLength(0);
    expect(assign).toHaveBeenCalledWith("/sign-in");
  });

  it("comes at the next request when the time is up, before a timer or an event tells the page", async () => {
    const { api, watchSessionEnd } = await loadPage();
    stops.push(watchSessionEnd(10 * MINUTE));
    await accept(api, "rp-1");

    vi.setSystemTime(Date.now() + 11 * MINUTE);
    const late = await outcomeOf(api.getCase("demo"));

    expect(late).toMatchObject(ABORTED);
    expect(sessionStorage).toHaveLength(0);
    expect(assign).toHaveBeenCalledWith("/sign-in");
  });
});
