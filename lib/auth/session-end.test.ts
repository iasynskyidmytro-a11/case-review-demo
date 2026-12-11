// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const MINUTE = 60_000;

const assign = vi.fn<(url: string) => void>();
const reload = vi.fn<() => void>();

const stops: (() => void)[] = [];

// The module keeps its state for the life of a page, so every test loads it
// anew and stops the watch it leaves running.
async function load() {
  const loaded = await import("@/lib/auth/session-end");
  return {
    ...loaded,
    watchSessionEnd: (msLeft: number) => {
      const stop = loaded.watchSessionEnd(msLeft);
      stops.push(stop);
      return stop;
    },
  };
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-02T09:00:00Z"));
  vi.stubGlobal("location", { assign, reload });
});

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  vi.useRealTimers();
});

describe("ending the session", () => {
  it("runs every cleanup once and then leaves for the sign-in page", async () => {
    const { endSession, onSessionEnd, sessionHasEnded } = await load();
    const order: string[] = [];
    onSessionEnd(() => order.push("first"));
    onSessionEnd(() => order.push("second"));
    assign.mockImplementation(() => order.push("leave"));

    endSession();
    endSession();

    expect(order).toEqual(["first", "second", "leave"]);
    expect(assign).toHaveBeenCalledWith("/sign-in");
    expect(sessionHasEnded()).toBe(true);
  });

  it("runs a cleanup at once when the session has already ended", async () => {
    const { endSession, onSessionEnd } = await load();
    endSession();
    const cleanup = vi.fn();

    const takeBack = onSessionEnd(cleanup);
    takeBack();

    expect(cleanup).toHaveBeenCalledOnce();
    expect(assign).toHaveBeenCalledOnce();
  });

  it("does not run a cleanup that was taken back", async () => {
    const { endSession, onSessionEnd } = await load();
    const cleanup = vi.fn();
    const takeBack = onSessionEnd(cleanup);

    takeBack();
    endSession();

    expect(cleanup).not.toHaveBeenCalled();
    expect(assign).toHaveBeenCalledOnce();
  });

  it("runs the other cleanups and still leaves when one of them throws", async () => {
    const { endSession, onSessionEnd } = await load();
    const failure = new Error("The cleanup failed.");
    const after = vi.fn();
    onSessionEnd(() => {
      throw failure;
    });
    onSessionEnd(after);

    expect(endSession).toThrow(failure);
    expect(after).toHaveBeenCalledOnce();
    expect(assign).toHaveBeenCalledWith("/sign-in");
  });
});

describe("a session whose time is watched", () => {
  it("is not ended before its time and is ended when the time is up", async () => {
    const { onSessionEnd, sessionHasEnded, watchSessionEnd } = await load();
    const cleanup = vi.fn();
    onSessionEnd(cleanup);
    watchSessionEnd(10 * MINUTE);

    await vi.advanceTimersByTimeAsync(10 * MINUTE - 1);
    const before = sessionHasEnded();
    await vi.advanceTimersByTimeAsync(1);

    expect(before).toBe(false);
    expect(cleanup).toHaveBeenCalledOnce();
    expect(assign).toHaveBeenCalledWith("/sign-in");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is ended at once when it has no time left", async () => {
    const { watchSessionEnd } = await load();

    watchSessionEnd(0);

    expect(assign).toHaveBeenCalledWith("/sign-in");
  });

  it.each([
    [
      "the tab is shown again",
      () => document.dispatchEvent(new Event("visibilitychange")),
    ],
    [
      "the window gets the focus back",
      () => window.dispatchEvent(new Event("focus")),
    ],
  ])(
    "is ended when %s after its time, though no timer ran",
    async (_when, comeBack) => {
      const { watchSessionEnd } = await load();
      watchSessionEnd(10 * MINUTE);

      vi.setSystemTime(Date.now() + 9 * MINUTE);
      comeBack();
      const early = assign.mock.calls.length;
      vi.setSystemTime(Date.now() + 2 * MINUTE);
      comeBack();

      expect(early).toBe(0);
      expect(assign).toHaveBeenCalledWith("/sign-in");
    },
  );

  it("is ended by whoever asks first after its time", async () => {
    const { sessionHasEnded, watchSessionEnd } = await load();
    watchSessionEnd(10 * MINUTE);

    vi.setSystemTime(Date.now() + 10 * MINUTE);

    expect(assign).not.toHaveBeenCalled();
    expect(sessionHasEnded()).toBe(true);
    expect(assign).toHaveBeenCalledWith("/sign-in");
  });

  it("is not ended early by a time that is longer than a timer can wait", async () => {
    const { watchSessionEnd } = await load();
    const longest = 2 ** 31 - 1;
    watchSessionEnd(longest + MINUTE);

    await vi.advanceTimersByTimeAsync(longest);
    const early = assign.mock.calls.length;
    await vi.advanceTimersByTimeAsync(MINUTE);

    expect(early).toBe(0);
    expect(assign).toHaveBeenCalledOnce();
  });

  it("gets no more time from a number that is used again later", async () => {
    const { watchSessionEnd } = await load();
    const stop = watchSessionEnd(10 * MINUTE);
    await vi.advanceTimersByTimeAsync(4 * MINUTE);
    stop();

    watchSessionEnd(10 * MINUTE);
    await vi.advanceTimersByTimeAsync(6 * MINUTE - 1);
    const early = assign.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);

    expect(early).toBe(0);
    expect(assign).toHaveBeenCalledWith("/sign-in");
  });

  it("ends at the nearer time when a later number of the server leaves less", async () => {
    const { watchSessionEnd } = await load();
    watchSessionEnd(10 * MINUTE);
    await vi.advanceTimersByTimeAsync(4 * MINUTE);

    watchSessionEnd(6 * MINUTE - 2000);
    await vi.advanceTimersByTimeAsync(6 * MINUTE - 2001);
    const early = assign.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);

    expect(early).toBe(0);
    expect(assign).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is no longer watched after the watch is stopped: no timer and no listener stays", async () => {
    const { watchSessionEnd } = await load();
    const stop = watchSessionEnd(10 * MINUTE);

    stop();
    vi.setSystemTime(Date.now() + 11 * MINUTE);
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );

    expect(vi.getTimerCount()).toBe(0);
    expect(assign).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("a page that the browser brings back from its cache", () => {
  const comeBack = () =>
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );

  it("is loaded again, so the server checks the session", async () => {
    const { watchSessionEnd } = await load();
    watchSessionEnd(10 * MINUTE);

    window.dispatchEvent(new PageTransitionEvent("pageshow"));
    const afterAPlainShow = reload.mock.calls.length;
    comeBack();

    expect(afterAPlainShow).toBe(0);
    expect(reload).toHaveBeenCalledOnce();
    expect(assign).not.toHaveBeenCalled();
  });

  it("is cleaned up and left when the time of its session ran out meanwhile", async () => {
    const { onSessionEnd, watchSessionEnd } = await load();
    const cleanup = vi.fn();
    onSessionEnd(cleanup);
    watchSessionEnd(10 * MINUTE);

    vi.setSystemTime(Date.now() + 11 * MINUTE);
    comeBack();

    expect(cleanup).toHaveBeenCalledOnce();
    expect(assign).toHaveBeenCalledWith("/sign-in");
    expect(reload).not.toHaveBeenCalled();
  });

  it("is loaded again when its session had ended before it was put away", async () => {
    const { endSession, watchSessionEnd } = await load();
    watchSessionEnd(10 * MINUTE);
    endSession();

    comeBack();

    expect(assign).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
  });
});
