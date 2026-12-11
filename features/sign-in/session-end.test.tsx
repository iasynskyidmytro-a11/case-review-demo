// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SessionEnd } from "@/features/sign-in/session-end";

const MINUTE = 60_000;
const START = new Date("2026-03-02T09:00:00Z");
const assign = vi.fn<(url: string) => void>();

// Both tests start at the same moment: the end of the session is kept for
// the whole file.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  vi.stubGlobal("location", { assign });
});

afterEach(() => {
  vi.useRealTimers();
});

it("watches the time of the session only while the page shows it", () => {
  const page = render(<SessionEnd endsInMs={10 * MINUTE} />);

  page.unmount();
  vi.setSystemTime(START.getTime() + 11 * MINUTE);
  window.dispatchEvent(new Event("focus"));
  document.dispatchEvent(new Event("visibilitychange"));

  expect(vi.getTimerCount()).toBe(0);
  expect(assign).not.toHaveBeenCalled();
});

it("leaves for the sign-in page when the time of the session is up", async () => {
  render(<SessionEnd endsInMs={10 * MINUTE} />);

  await vi.advanceTimersByTimeAsync(10 * MINUTE - 1);
  const early = assign.mock.calls.length;
  await vi.advanceTimersByTimeAsync(1);

  expect(early).toBe(0);
  expect(assign).toHaveBeenCalledWith("/sign-in");
});
