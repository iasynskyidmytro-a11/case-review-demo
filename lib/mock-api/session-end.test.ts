// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatStreamEvent } from "@/lib/api/client";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";
import { openMock, outcomeOf, QUESTION_ID } from "@/lib/mock-api/test-kit";

const MINUTE = 60_000;
const ABORTED = { name: "AbortError" };

const assign = vi.fn<(url: string) => void>();
const stops: (() => void)[] = [];
let answerOfTheServer: () => Promise<Response>;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-02T09:00:00Z"));
  // The client of the library reads the address of the page from here.
  const { origin } = window.location;
  vi.stubGlobal("location", { origin, assign, reload: vi.fn() });
  answerOfTheServer = () => Promise.resolve(Response.json({ success: true }));
  vi.stubGlobal("fetch", () => answerOfTheServer());
});

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  vi.useRealTimers();
});

async function openPage(session = "session-one", msLeft = 10 * MINUTE) {
  const { onSessionEnd, sessionHasEnded, watchSessionEnd } = await import(
    "@/lib/auth/session-end"
  );
  const { signOut } = await import("@/lib/auth/client");
  const opened = openMock(session, { sessionHasEnded });
  onSessionEnd(opened.mock.close);
  stops.push(watchSessionEnd(msLeft));
  return { ...opened, signOut };
}

type Page = Awaited<ReturnType<typeof openPage>>;

const BUSY_MS =
  MOCK_TIMING.answerMs + MOCK_TIMING.slowAnswerMs + MOCK_TIMING.slowPieceMs;

async function restOf(reader: AsyncIterator<ChatStreamEvent>) {
  const events: ChatStreamEvent[] = [];
  for (;;) {
    const next = await reader.next();
    if (next.done === true) return events;
    events.push(next.value);
  }
}

// Takes BUSY_MS. After it a change still waits two seconds, and the stream
// 400 ms for its next piece.
async function busy({ api, mock }: Page) {
  const saved = api.putReviewPointDecision("demo", "rp-1", {
    outcome: "accepted",
  });
  await vi.advanceTimersByTimeAsync(MOCK_TIMING.answerMs);
  await saved;
  mock.setSlow(true);
  const sent = api.sendChatMessage("demo", { id: QUESTION_ID, text: "Why?" });
  await vi.advanceTimersByTimeAsync(
    MOCK_TIMING.slowAnswerMs + MOCK_TIMING.slowPieceMs,
  );
  const stream = await sent;
  if (stream.status !== 200) throw new Error("A stream was expected.");
  const reader = stream.stream[Symbol.asyncIterator]();
  await reader.next();
  const change = outcomeOf(
    api.putReviewPointDecision("demo", "rp-2", { outcome: "rejected" }),
  );
  const answer = outcomeOf(restOf(reader));
  return { change, answer };
}

async function expectNothingLeft(
  page: Page,
  running: Awaited<ReturnType<typeof busy>>,
) {
  expect(await running.change).toMatchObject(ABORTED);
  expect(await running.answer).toMatchObject(ABORTED);
  expect(sessionStorage).toHaveLength(0);
  expect(await outcomeOf(page.api.getCase("demo"))).toMatchObject(ABORTED);
  expect(
    await outcomeOf(
      page.api.putReviewPointDecision("demo", "rp-3", { outcome: "accepted" }),
    ),
  ).toMatchObject(ABORTED);
  expect(sessionStorage).toHaveLength(0);
  expect(assign).toHaveBeenCalledWith("/sign-in");
}

describe("a sign-out", () => {
  it("that worked cancels what is running, removes the demo data and refuses what comes later", async () => {
    const page = await openPage();
    const running = await busy(page);

    expect(await page.signOut()).toBe(true);

    await expectNothingLeft(page, running);
    // The client of the library leaves a short timer of its own.
    await vi.advanceTimersByTimeAsync(50);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("that did not work changes nothing: the data stays and the mock still answers", async () => {
    const page = await openPage();
    const running = await busy(page);
    answerOfTheServer = () => Promise.reject(new TypeError("Failed to fetch"));

    expect(await page.signOut()).toBe(false);
    await vi.advanceTimersByTimeAsync(MOCK_TIMING.slowAnswerMs);

    await vi.advanceTimersByTimeAsync(MOCK_TIMING.slowAnswerMs);
    expect(await running.change).toMatchObject({ status: 200 });
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect((await running.answer) as ChatStreamEvent[]).toContainEqual(
      expect.objectContaining({ type: "done" }),
    );
    expect(sessionStorage).toHaveLength(1);
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("a session whose time is up", () => {
  it("ends in an open tab the same way a sign-out does", async () => {
    const page = await openPage("session-one", 10 * MINUTE);
    await vi.advanceTimersByTimeAsync(10 * MINUTE - BUSY_MS - 200);
    const running = await busy(page);

    await vi.advanceTimersByTimeAsync(200);

    await expectNothingLeft(page, running);
  });

  it("ends when the user comes back to a tab whose timers did not run", async () => {
    const page = await openPage("session-one", 10 * MINUTE);
    const running = await busy(page);

    vi.setSystemTime(Date.now() + 11 * MINUTE);
    document.dispatchEvent(new Event("visibilitychange"));

    await expectNothingLeft(page, running);
  });

  it("ends at the first request that comes after it, before any event tells the page", async () => {
    const page = await openPage("session-one", 10 * MINUTE);
    const running = await busy(page);

    vi.setSystemTime(Date.now() + 11 * MINUTE);
    const late = await outcomeOf(
      page.api.putReviewPointDecision("demo", "rp-4", { outcome: "accepted" }),
    );

    expect(late).toMatchObject(ABORTED);
    await expectNothingLeft(page, running);
  });

  it("is not stored into by a change that was waiting when the time ran out", async () => {
    const page = await openPage("session-one", 10 * MINUTE);
    const running = await busy(page);

    vi.setSystemTime(Date.now() + 11 * MINUTE);
    await vi.advanceTimersByTimeAsync(MOCK_TIMING.slowAnswerMs);

    await expectNothingLeft(page, running);
  });
});

describe("a session whose time runs out while the mock is at work", () => {
  it("ends before a change that waits for its answer is stored, with nothing else to end it", async () => {
    const page = await openPage("session-one", 10 * MINUTE);
    const change = outcomeOf(
      page.api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
    );
    await vi.advanceTimersByTimeAsync(MOCK_TIMING.answerMs - 1);

    vi.setSystemTime(Date.now() + 11 * MINUTE);
    await vi.advanceTimersByTimeAsync(1);

    expect(await change).toMatchObject(ABORTED);
    expect(sessionStorage).toHaveLength(0);
    expect(assign).toHaveBeenCalledWith("/sign-in");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("ends in the middle of an answer, which is then not stored", async () => {
    const page = await openPage("session-one", 10 * MINUTE);
    const sent = page.api.sendChatMessage("demo", {
      id: QUESTION_ID,
      text: "Why?",
    });
    await vi.advanceTimersByTimeAsync(
      MOCK_TIMING.answerMs + MOCK_TIMING.pieceMs,
    );
    const stream = await sent;
    if (stream.status !== 200) throw new Error("A stream was expected.");
    const reader = stream.stream[Symbol.asyncIterator]();
    await reader.next();
    const answer = outcomeOf(restOf(reader));

    vi.setSystemTime(Date.now() + 11 * MINUTE);
    await vi.advanceTimersByTimeAsync(MOCK_TIMING.pieceMs);

    expect(await answer).toMatchObject(ABORTED);
    expect(sessionStorage).toHaveLength(0);
    expect(assign).toHaveBeenCalledWith("/sign-in");
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("the end of an old session", () => {
  it("leaves the data that a new session has stored since", async () => {
    const old = await openPage("session-one");
    await busy(old);
    const next = openMock("session-two");
    const saved = next.api.putReviewPointDecision("demo", "rp-5", {
      outcome: "accepted",
    });
    await vi.advanceTimersByTimeAsync(MOCK_TIMING.answerMs);
    await saved;
    const stored = sessionStorage.getItem(sessionStorage.key(0) ?? "");

    expect(await old.signOut()).toBe(true);

    expect(sessionStorage.getItem(sessionStorage.key(0) ?? "")).toBe(stored);
    expect(stored).toContain("rp-5");
  });
});
