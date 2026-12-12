// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiProvider } from "@/app/cases/api-provider";
import { getQueryClient } from "@/app/cases/query-client";
import { QueryProvider } from "@/app/cases/query-provider";
import { Chat } from "@/features/chat/chat";
import { ChatSession } from "@/features/chat/chat-session";
import {
  ANSWER,
  ask,
  field,
  list,
  pressEnter,
  QUESTION,
  shown,
} from "@/features/chat/test-kit";
import {
  CHAT_JOKES,
  DEFAULT_CHAT_ANSWER,
  NO_MORE_JOKES,
} from "@/lib/demo-data/fixtures";
import { wait, waitForTheMock } from "@/lib/mock-api/component-test-kit";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";

const { answerMs, pieceMs } = MOCK_TIMING;
const TOPICS = ["motor vehicle expenses", "the loan to a director"];

const fetchOfTheBrowser = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchOfTheBrowser);
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

function show(apiBaseUrl: string | undefined) {
  render(
    <QueryProvider>
      <ApiProvider
        apiBaseUrl={apiBaseUrl}
        sessionMark="session-one"
        signedInUser={null}
      >
        <ChatSession caseId="demo">
          <Chat />
        </ChatSession>
      </ApiProvider>
    </QueryProvider>,
  );
}

function phraseButtons(): HTMLElement[] {
  return Array.from(list().querySelectorAll<HTMLElement>("p button"));
}

function phrases(): (string | null)[] {
  return phraseButtons().map((phrase) => phrase.textContent);
}

async function toTheEnd() {
  await wait(answerMs + pieceMs * 80);
  await waitForTheMock();
}

it("leaves the words of a real API plain, also when they are those of a demo answer, and greets with nothing", async () => {
  fetchOfTheBrowser.mockImplementation(() =>
    Promise.resolve(
      Response.json([QUESTION, { ...ANSWER, text: DEFAULT_CHAT_ANSWER }]),
    ),
  );

  show("https://api.example/v1");
  await wait();

  expect(shown()).toEqual([
    ["You", QUESTION.text],
    ["Assistant", DEFAULT_CHAT_ANSWER],
  ]);
  expect(phrases()).toEqual([]);
});

it("says that there are no messages when a real API has none", async () => {
  fetchOfTheBrowser.mockImplementation(() =>
    Promise.resolve(Response.json([])),
  );

  show("https://api.example/v1");
  await wait();

  expect(screen.getByText("No messages yet.")).toBeVisible();
  expect(screen.queryByRole("list", { name: "Messages" })).toBeNull();
});

// The only test here that opens the mock: a page keeps one for its lifetime.
it("opens the chat of the demo with its first message, whose phrases put their words into the message field, and tells the jokes they lead to", async () => {
  show(undefined);
  await waitForTheMock();
  const atTheStart = { messages: shown(), phrases: phrases() };

  fireEvent.click(within(list()).getByRole("button", { name: "joke" }));
  const picked = { draft: field().value, messages: shown().length };
  for (let joke = 0; joke < 4; joke += 1) {
    if (joke > 0) ask("Tell me a joke");
    else pressEnter();
    await toTheEnd();
  }
  const answers = shown()
    .filter(([who]) => who === "Assistant")
    .map(([, text]) => text);
  const speakers = new Set(
    Array.from(list().querySelectorAll("b"), (name) => name.textContent),
  );
  const [, , , motor, loan] = phraseButtons();
  fireEvent.click(loan);
  const stored = (
    JSON.parse(sessionStorage.getItem("case-review-demo") ?? "{}") as {
      messages: { text: string }[];
    }
  ).messages.map(({ text }) => text);

  expect(atTheStart).toEqual({
    messages: [["Assistant", DEFAULT_CHAT_ANSWER]],
    phrases: ["joke", ...TOPICS],
  });
  expect(picked).toEqual({ draft: "joke", messages: 1 });
  expect(answers).toEqual([DEFAULT_CHAT_ANSWER, ...CHAT_JOKES, NO_MORE_JOKES]);
  expect(speakers).toEqual(
    new Set([
      "Gentleman:",
      "Butler:",
      "Woman:",
      "Zorro:",
      "Horse:",
      "Doctor:",
      "Trainee:",
    ]),
  );
  expect(phrases()).toEqual(["joke", ...TOPICS, ...TOPICS]);
  expect(motor).toHaveTextContent(TOPICS[0]);
  expect(field()).toHaveValue(TOPICS[1]);
  expect(field()).toHaveFocus();
  expect(stored).toHaveLength(8);
  expect(stored).not.toContain(DEFAULT_CHAT_ANSWER);
});
