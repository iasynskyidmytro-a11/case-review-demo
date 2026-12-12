// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CaseWorkspace } from "@/app/cases/case-workspace";
import { getQueryClient } from "@/app/cases/query-client";
import { screenThatIs } from "@/app/cases/screen-test-kit";
import { Chat } from "@/features/chat/chat";
import {
  ask,
  FIELD,
  field,
  MESSAGES,
  MOCK_ANSWER,
  mockWith,
  page,
  posts,
  QUESTION,
  shown,
  type,
} from "@/features/chat/test-kit";
import { wait, waitForTheMock } from "@/lib/mock-api/component-test-kit";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";

const { answerMs, pieceMs } = MOCK_TIMING;
const TO_THE_END = pieceMs * 20;
const DRAFT = "And the superannuation?";
const WHOLE = [
  ["You", QUESTION.text],
  ["Assistant", MOCK_ANSWER],
];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

async function caseOn(width: "wide" | "narrow") {
  const window = screenThatIs(width);
  const kit = mockWith([]);
  render(
    page(kit.api, {
      chat: (
        <CaseWorkspace
          reviewPoints={<p>The review points</p>}
          chat={<Chat />}
        />
      ),
    }),
  );
  await waitForTheMock();
  return { ...kit, window };
}

function openThePanel() {
  fireEvent.click(screen.getByRole("button", { name: "Open chat" }));
}

function closeThePanel() {
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
}

it("keeps the text being typed when the panel is closed and opened again, and when the width crosses 1024 px both ways", async () => {
  const { window } = await caseOn("narrow");
  openThePanel();
  type(DRAFT);

  closeThePanel();
  const whileClosed = screen.queryByRole("textbox", FIELD);
  openThePanel();
  const inThePanelAgain = field().value;
  window.become("wide");
  const inTheColumn = field().value;
  window.become("narrow");
  const outOfThePage = screen.queryByRole("textbox", FIELD);
  openThePanel();

  expect([whileClosed, outOfThePage]).toEqual([null, null]);
  expect({ inThePanelAgain, inTheColumn }).toEqual({
    inThePanelAgain: DRAFT,
    inTheColumn: DRAFT,
  });
  expect(field()).toHaveValue(DRAFT);
});

it("lets an answer go on while the panel is closed: it ends, is there when the panel is opened, was asked for once and is not announced then", async () => {
  const { requests, storage } = await caseOn("narrow");
  openThePanel();

  ask(QUESTION.text);
  await wait(answerMs + pieceMs);
  const beforeClosing = shown()[1];
  closeThePanel();
  await wait(TO_THE_END);
  await waitForTheMock();
  openThePanel();

  expect(beforeClosing.at(-1)).toBe("Answering...");
  expect(shown()).toEqual(WHOLE);
  expect(posts(requests)).toHaveLength(1);
  expect(storage.read().messages.map(({ role }) => role)).toEqual([
    "user",
    "assistant",
  ]);
  expect(
    within(screen.getByRole("dialog")).getByRole("status"),
  ).toBeEmptyDOMElement();
});

it("lets an answer go on while the width crosses 1024 px both ways, with the history and the next message being typed", async () => {
  const { requests, window } = await caseOn("wide");

  ask(QUESTION.text);
  await wait(answerMs + pieceMs);
  const inTheColumn = shown()[1][1] ?? "";
  type(DRAFT);
  window.become("narrow");
  const outOfThePage = screen.queryByRole("list", MESSAGES);
  await wait(pieceMs);
  openThePanel();
  const inThePanel = shown()[1];
  window.become("wide");
  await wait(TO_THE_END);
  await waitForTheMock();

  expect(outOfThePage).toBeNull();
  expect((inThePanel[1] ?? "").length).toBeGreaterThan(inTheColumn.length);
  expect(inThePanel.at(-1)).toBe("Answering...");
  expect(shown()).toEqual(WHOLE);
  expect(field()).toHaveValue(DRAFT);
  expect(posts(requests)).toHaveLength(1);
});

it("keeps the part of a stopped answer with its mark, and a failure with its Try again, when the panel is closed and when the width crosses 1024 px", async () => {
  const { mock, window } = await caseOn("narrow");
  openThePanel();
  ask(QUESTION.text);
  await wait(answerMs + pieceMs);
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  await wait();
  await waitForTheMock();
  mock.failNextAnswer();
  ask(DRAFT);
  await wait(answerMs + pieceMs * 2);
  await waitForTheMock();
  const before = shown();

  closeThePanel();
  openThePanel();
  const inThePanelAgain = shown();
  window.become("wide");

  expect(before.map((parts) => parts.at(-1))).toEqual([
    QUESTION.text,
    "Stopped",
    DRAFT,
    "The answer was not completed.Try again",
  ]);
  expect(before.map((parts) => parts.length)).toEqual([2, 3, 2, 3]);
  expect(inThePanelAgain).toEqual(before);
  expect(shown()).toEqual(before);
});
