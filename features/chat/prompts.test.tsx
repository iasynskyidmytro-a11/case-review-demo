// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import { AnswerPrompts } from "@/features/chat/answer-prompts";
import { Chat } from "@/features/chat/chat";
import {
  ANSWER,
  ask,
  field,
  heldAnswer,
  history,
  list,
  page,
  pressEnter,
  QUESTION,
  shown,
  type,
} from "@/features/chat/test-kit";
import type { ChatMessage, ChatMessageInput } from "@/lib/api/client";
import { server, wait } from "@/lib/mock-api/component-test-kit";

const GUIDE = "Ask me about the ledger, or for a summary.";
const PHRASES = ["the ledger", "a summary"];
const GUIDING: ChatMessage[] = [QUESTION, { ...ANSWER, text: GUIDE }];
const NO_PHRASE = [0, 0];
const TALK = [
  "Two people meet.",
  "",
  'Ann: "Hello."',
  'Bartholomew: "Good day to you."',
  "They part.",
].join("\n");
const SPEAKERS = ["Ann", "Bartholomew"];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

function promptsOf(answer: string): string[] {
  return answer === GUIDE ? PHRASES : [];
}

function speakersOf(answer: string): string[] {
  return answer !== "" && TALK.startsWith(answer) ? SPEAKERS : [];
}

function said(): (string | null | undefined)[][] {
  return Array.from(list().querySelectorAll("b"), (name) => [
    name.textContent,
    name.nextElementSibling?.textContent,
  ]);
}

async function chatOf(
  messages: ChatMessage[],
  { named = true, greeting }: { named?: boolean; greeting?: string } = {},
) {
  const kit = server();
  const chat = named ? (
    <AnswerPrompts of={promptsOf} speakersOf={speakersOf} greeting={greeting}>
      <Chat />
    </AnswerPrompts>
  ) : (
    <Chat />
  );
  render(page(kit.api, { chat }));
  await kit.answer(history(messages));
  return kit;
}

function phrase(name: string): HTMLElement {
  return within(list()).getByRole("button", { name });
}

function phrasesShown(): number[] {
  return PHRASES.map(
    (name) => within(list()).queryAllByRole("button", { name }).length,
  );
}

describe("the phrases that an answer names", () => {
  it("are controls inside its text, which stays as it is", async () => {
    await chatOf(GUIDING);

    expect(phrasesShown()).toEqual([1, 1]);
    expect(shown()).toEqual([
      ["You", QUESTION.text],
      ["Assistant", GUIDE],
    ]);
  });

  it("are named by their own words, and say what a press does", async () => {
    await chatOf(GUIDING);

    for (const name of PHRASES) {
      expect(phrase(name)).toHaveAccessibleName(name);
      expect(phrase(name)).toHaveAccessibleDescription(
        "Puts this phrase into the message field.",
      );
    }
  });

  it.each(PHRASES)(
    "put '%s' into the message field in place of what was typed, with the focus there, and send nothing until Enter",
    async (name) => {
      const { requests } = await chatOf(GUIDING);
      type("Something else");

      fireEvent.click(phrase(name));
      await wait();
      const picked = {
        draft: field().value,
        focused: document.activeElement === field(),
        requests: requests.length,
      };
      type(`${name}, please`);
      pressEnter();
      await wait();

      expect(picked).toEqual({ draft: name, focused: true, requests: 1 });
      expect(((await requests[1].json()) as ChatMessageInput).text).toBe(
        `${name}, please`,
      );
    },
  );

  it("are reached with Tab and pressed with Enter and with the space bar", async () => {
    await chatOf(GUIDING);
    // The keys of the test tool wait for the real clock.
    vi.useRealTimers();
    const user = userEvent.setup();

    await user.tab();
    await user.tab();
    await user.tab();
    const first = document.activeElement?.textContent;
    await user.tab();
    const second = document.activeElement?.textContent;
    await user.keyboard("{Enter}");
    const byEnter = { draft: field().value, focused: field() };
    phrase(PHRASES[0]).focus();
    await user.keyboard(" ");

    expect([first, second]).toEqual(PHRASES);
    expect(byEnter.draft).toBe(PHRASES[1]);
    expect(byEnter.focused).toBe(field());
    expect(field()).toHaveValue(PHRASES[0]);
    expect(field()).toHaveFocus();
  });

  it("are no controls with nobody to name them", async () => {
    await chatOf(GUIDING, { named: false });

    expect(phrasesShown()).toEqual(NO_PHRASE);
    expect(shown()[1]).toEqual(["Assistant", GUIDE]);
  });

  it("are no controls in a message of the user", async () => {
    await chatOf([{ ...QUESTION, text: GUIDE }, ANSWER]);

    expect(shown()[0]).toEqual(["You", GUIDE]);
    expect(phrasesShown()).toEqual(NO_PHRASE);
  });

  it.each(["error", "stop"] as const)(
    "are no controls while the answer is running, nor when it has ended by %s, and are controls when it is whole",
    async (end) => {
      const { answer } = await chatOf([]);
      ask(QUESTION.text);
      await wait();
      const held = heldAnswer();
      await answer(held.response);
      await held.send({ type: "delta", text: GUIDE });
      const running = phrasesShown();

      if (end === "stop") {
        fireEvent.click(
          within(document.body).getByRole("button", { name: "Stop" }),
        );
        await wait();
      } else {
        await held.send({
          type: "error",
          problem: { title: "It failed", status: 500, code: "answer-failed" },
        });
      }
      const ended = phrasesShown();
      await answer(history([]));
      fireEvent.click(
        within(list()).getByRole("button", { name: "Try again" }),
      );
      await wait();
      const again = heldAnswer();
      await answer(again.response);
      await again.send({ type: "done", message: { ...ANSWER, text: GUIDE } });

      expect([running, ended]).toEqual([NO_PHRASE, NO_PHRASE]);
      expect(phrasesShown()).toEqual([1, 1]);
    },
  );
});

describe("the first message that the chat is given to open with", () => {
  it("stands in place of the words of a chat with no messages, with its phrases as controls", async () => {
    await chatOf([], { greeting: GUIDE });

    fireEvent.click(phrase(PHRASES[1]));

    expect(shown()).toEqual([["Assistant", GUIDE]]);
    expect(screen.queryByText("No messages yet.")).toBeNull();
    expect(phrasesShown()).toEqual([1, 1]);
    expect(field()).toHaveValue(PHRASES[1]);
    expect(field()).toHaveFocus();
  });

  it("stays first above the history and above a message that is sent, and is no message of the API", async () => {
    const { requests } = await chatOf([QUESTION, ANSWER], { greeting: GUIDE });

    ask("And the superannuation?");
    await wait();

    expect(shown().map(([, text]) => text)).toEqual([
      GUIDE,
      QUESTION.text,
      ANSWER.text,
      "And the superannuation?",
      "Answering...",
    ]);
    expect(requests.map(({ method }) => method)).toEqual(["GET", "POST"]);
    expect(((await requests[1].json()) as ChatMessageInput).text).toBe(
      "And the superannuation?",
    );
  });
});

describe("an answer that is a dialogue", () => {
  it("has the names of its speakers in bold, each before what that speaker says, and keeps its text as it was sent", async () => {
    await chatOf([QUESTION, { ...ANSWER, text: TALK }]);

    expect(said()).toEqual([
      ["Ann:", '"Hello."'],
      ["Bartholomew:", '"Good day to you."'],
    ]);
    expect(shown()[1]).toEqual(["Assistant", TALK]);
  });

  it("is drawn that way while it is still coming", async () => {
    const { answer } = await chatOf([]);
    ask(QUESTION.text);
    await wait();
    const held = heldAnswer();
    await answer(held.response);

    await held.send({ type: "delta", text: TALK.slice(0, 30) });

    expect(TALK.slice(0, 30)).toBe('Two people meet.\n\nAnn: "Hello.');
    expect(said()).toEqual([["Ann:", '"Hello.']]);
    expect(shown()[1]).toEqual([
      "Assistant",
      TALK.slice(0, 30),
      "Answering...",
    ]);
  });

  it("is plain text with nobody to name its speakers", async () => {
    await chatOf([QUESTION, { ...ANSWER, text: TALK }], { named: false });

    expect(said()).toEqual([]);
    expect(shown()[1]).toEqual(["Assistant", TALK]);
  });
});
