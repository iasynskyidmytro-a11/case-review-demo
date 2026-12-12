// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import { ask, mockWith, page, posts, shown } from "@/features/chat/test-kit";
import { CHAT_JOKES } from "@/lib/demo-data/fixtures";
import { wait, waitForTheMock } from "@/lib/mock-api/component-test-kit";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";
import { openMock } from "@/lib/mock-api/test-kit";

const { answerMs, pieceMs } = MOCK_TIMING;
const TO_THE_END = pieceMs * 80;
const [FIRST, SECOND] = CHAT_JOKES;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

async function demoChat() {
  const kit = mockWith([]);
  const view = render(page(kit.api));
  await waitForTheMock();
  return { ...kit, view };
}

async function toTheEnd() {
  await wait(answerMs + TO_THE_END);
  await waitForTheMock();
}

// A new page over the same session storage.
async function reloaded() {
  render(page(openMock().api));
  await waitForTheMock();
}

function button(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

it("tells a joke through the stream like any answer, with its line break", async () => {
  await demoChat();

  ask("Tell me a joke");
  await wait(answerMs + pieceMs);
  const growing = shown()[1];
  await toTheEnd();

  expect(FIRST.startsWith(growing[1] ?? "?")).toBe(true);
  expect(growing.at(-1)).toBe("Answering...");
  expect(shown()).toEqual([
    ["You", "Tell me a joke"],
    ["Assistant", FIRST],
  ]);
  expect(FIRST).toContain("\n");
});

it("uses up no joke by Stop: Try again tells the same one, and the question is stored once", async () => {
  const { requests, storage } = await demoChat();
  ask("joke");
  await wait(answerMs + pieceMs);

  fireEvent.click(button("Stop"));
  await wait();
  await waitForTheMock();
  fireEvent.click(button("Try again"));
  await toTheEnd();
  ask("joke");
  await toTheEnd();

  expect(shown().map(([, text]) => text)).toEqual([
    "joke",
    FIRST,
    "joke",
    SECOND,
  ]);
  expect(posts(requests)).toHaveLength(3);
  expect(storage.read().messages.map(({ role }) => role)).toEqual([
    "user",
    "assistant",
    "user",
    "assistant",
  ]);
});

it("uses up no joke by an answer that failed: Try again tells the same one", async () => {
  const { mock } = await demoChat();
  mock.failNextAnswer();
  ask("joke");
  await wait(answerMs + pieceMs * 2);
  await waitForTheMock();
  const failed = screen.getAllByRole("alert").length;

  fireEvent.click(button("Try again"));
  await toTheEnd();

  expect(failed).toBe(1);
  expect(shown()).toEqual([
    ["You", "joke"],
    ["Assistant", FIRST],
  ]);
});

it("goes on with the next joke after a reload", async () => {
  const { view } = await demoChat();
  ask("joke");
  await toTheEnd();
  view.unmount();
  getQueryClient().clear();

  await reloaded();
  ask("joke");
  await toTheEnd();

  expect(shown().map(([, text]) => text)).toEqual([
    "joke",
    FIRST,
    "joke",
    SECOND,
  ]);
});
