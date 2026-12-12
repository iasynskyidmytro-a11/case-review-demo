// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import {
  ANSWER,
  ask,
  field,
  HISTORY,
  heldAnswer,
  history,
  list,
  MESSAGES,
  MOCK_ANSWER,
  mockWith,
  page,
  posts,
  pressEnter,
  QUESTION,
  shown,
  type,
} from "@/features/chat/test-kit";
import type { ChatMessage, ChatMessageInput } from "@/lib/api/client";
import {
  server,
  wait,
  waitForTheMock,
} from "@/lib/mock-api/component-test-kit";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";
import { BASE_URL } from "@/lib/mock-api/test-kit";

const { answerMs, pieceMs } = MOCK_TIMING;
const TO_THE_END = pieceMs * 20;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const ASKED = ["You", QUESTION.text];
const ANSWERING = ["Assistant", "Answering..."];
const NEXT = "And the superannuation?";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

async function chatOf(messages: ChatMessage[]) {
  const kit = server();
  render(page(kit.api));
  await kit.answer(history(messages));
  return kit;
}

async function demoChat() {
  const kit = mockWith([]);
  render(page(kit.api));
  await waitForTheMock();
  return kit;
}

async function sentBy(request: Request): Promise<ChatMessageInput> {
  return (await request.json()) as ChatMessageInput;
}

function button(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

function status(): HTMLElement {
  return screen.getByRole("status");
}

function asStored(id: string): ChatMessage[] {
  return [
    { ...QUESTION, id },
    { ...ANSWER, inReplyTo: id },
  ];
}

describe("a message", () => {
  it("is sent by Enter: it is on the screen at once, the field is empty, and its id is a UUID that the page made", async () => {
    const { requests } = await chatOf([]);

    type(QUESTION.text);
    const taken = !pressEnter();
    const atOnce = { messages: shown(), draft: field().value };
    await wait();

    expect(taken).toBe(true);
    expect(atOnce).toEqual({ messages: [ASKED, ANSWERING], draft: "" });
    expect(requests).toHaveLength(2);
    expect(`${requests[1].method} ${requests[1].url}`).toBe(
      `POST ${BASE_URL}/cases/demo/chat/messages`,
    );
    expect(await sentBy(requests[1])).toEqual({
      id: expect.stringMatching(UUID) as string,
      text: QUESTION.text,
    });
  });

  it("is sent by Send as well", async () => {
    const { requests } = await chatOf([]);

    type(QUESTION.text);
    fireEvent.click(button("Send"));
    await wait();

    expect(shown()).toEqual([ASKED, ANSWERING]);
    expect((await sentBy(requests[1])).text).toBe(QUESTION.text);
  });

  it("is not sent by Shift+Enter, nor by the Enter that ends a word composed with an input method", async () => {
    const { requests } = await chatOf([]);

    type(QUESTION.text);
    const leftToTheField = {
      shift: pressEnter({ shiftKey: true }),
      composing: pressEnter({ isComposing: true }),
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- the Enter that Safari marks with this code only.
      afterTheComposition: pressEnter({ keyCode: 229 }),
    };
    await wait();

    expect(leftToTheField).toEqual({
      shift: true,
      composing: true,
      afterTheComposition: true,
    });
    expect(requests).toHaveLength(1);
    expect(field()).toHaveValue(QUESTION.text);
  });

  it("of spaces only is not sent, and a message is sent without the spaces around it", async () => {
    const { requests } = await chatOf([]);

    type("  \n ");
    const send = button("Send").getAttribute("aria-disabled");
    pressEnter();
    fireEvent.click(button("Send"));
    await wait();
    const afterSpaces = requests.length;
    ask(`  ${QUESTION.text} \n`);
    await wait();

    expect(send).toBe("true");
    expect(afterSpaces).toBe(1);
    expect((await sentBy(requests[1])).text).toBe(QUESTION.text);
  });

  it("cannot be longer than 2000 characters, counted as the API counts them", async () => {
    const { requests } = await chatOf([]);

    type("😀".repeat(2001));
    const typed = Array.from(field().value).length;
    pressEnter();
    await wait();

    expect(typed).toBe(2000);
    expect(Array.from((await sentBy(requests[1])).text)).toHaveLength(2000);
  });
});

describe("the answer of the mock", () => {
  it("grows as its pieces come, and is a message of the list when it is whole", async () => {
    const { storage } = await demoChat();

    ask(QUESTION.text);
    await wait(answerMs);
    const beforeAPiece = shown();
    await wait(pieceMs);
    const first = shown()[1][1] ?? "";
    await wait(pieceMs);
    const second = shown()[1];
    await wait(TO_THE_END);
    const whole = shown();
    await waitForTheMock();

    expect(beforeAPiece).toEqual([ASKED, ANSWERING]);
    expect(first).not.toBe("");
    expect(MOCK_ANSWER.startsWith(second[1] ?? "?")).toBe(true);
    expect((second[1] ?? "").length).toBeGreaterThan(first.length);
    expect(second[2]).toBe("Answering...");
    expect(whole).toEqual([ASKED, ["Assistant", MOCK_ANSWER]]);
    expect(shown()).toEqual(whole);
    expect(storage.read().messages.map(({ role }) => role)).toEqual([
      "user",
      "assistant",
    ]);
  });

  it("is announced once, when it is whole, and not piece by piece", async () => {
    await demoChat();

    ask(QUESTION.text);
    await wait(answerMs + pieceMs);
    const afterAPiece = status().textContent;
    await wait(pieceMs);
    const afterTwo = status().textContent;
    await wait(TO_THE_END);
    const said = status().firstElementChild;
    await waitForTheMock();

    expect([afterAPiece, afterTwo]).toEqual(["", ""]);
    expect(said).toHaveTextContent(`Assistant: ${MOCK_ANSWER}`);
    expect(status().firstElementChild).toBe(said);
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("turns Send into Stop in the same button, which keeps the focus, and back", async () => {
    await demoChat();
    type(QUESTION.text);
    const send = button("Send");
    send.focus();

    fireEvent.click(send);
    await wait(answerMs + pieceMs);
    const whileAnswering = {
      sameButton: button("Stop") === send,
      focused: document.activeElement === send,
      inactive: send.getAttribute("aria-disabled"),
    };
    await wait(TO_THE_END);
    await waitForTheMock();

    expect(whileAnswering).toEqual({
      sameButton: true,
      focused: true,
      inactive: "false",
    });
    expect(button("Send")).toBe(send);
    expect(send).toHaveFocus();
    expect(send).toHaveAttribute("aria-disabled", "true");
  });

  it("takes the focus from no control when it ends", async () => {
    const { api } = mockWith([]);
    render(
      <>
        {page(api)}
        <button type="button">Sign out</button>
      </>,
    );
    await waitForTheMock();

    ask(QUESTION.text);
    button("Sign out").focus();
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    await wait(answerMs + TO_THE_END);
    await waitForTheMock();

    expect(shown()).toEqual([ASKED, ["Assistant", MOCK_ANSWER]]);
    expect(button("Sign out")).toHaveFocus();
    expect(focus).not.toHaveBeenCalled();
  });

  it("is the only one: while it runs no second message is sent, and the next one can be typed and sent after it", async () => {
    const { requests } = await demoChat();

    ask(QUESTION.text);
    await wait(answerMs + pieceMs);
    ask(NEXT);
    await wait();
    const whileAnswering = {
      posts: posts(requests).length,
      draft: field().value,
    };
    await wait(TO_THE_END);
    await waitForTheMock();
    pressEnter();
    await wait();

    expect(whileAnswering).toEqual({ posts: 1, draft: NEXT });
    expect(posts(requests)).toHaveLength(2);
    expect(field()).toHaveValue("");
    expect(shown().at(-2)).toEqual(["You", NEXT]);
  });
});

describe("the history and the exchanges of the page", () => {
  async function askAgain() {
    void getQueryClient().invalidateQueries();
    await wait();
  }

  it("keep a question and its answer on the screen, once, when the answer for the history was asked for before the message", async () => {
    const { requests, answer } = await chatOf([]);
    await askAgain();
    ask(QUESTION.text);
    await wait();
    const { id } = await sentBy(requests[2]);

    await answer(history([]));
    const held = heldAnswer();
    await answer(held.response);
    await held.send({ type: "delta", text: "It is 48% " });
    const duringTheAnswer = shown();
    await held.send({ type: "done", message: { ...ANSWER, inReplyTo: id } });
    const whenWhole = shown();
    await answer(history(asStored(id)));

    expect(duringTheAnswer).toEqual([
      ASKED,
      ["Assistant", "It is 48% ", "Answering..."],
    ]);
    expect(whenWhole).toEqual([ASKED, ["Assistant", ANSWER.text]]);
    expect(shown()).toEqual(whenWhole);
    expect(requests.map(({ method }) => method)).toEqual([
      "GET",
      "GET",
      "POST",
      "GET",
    ]);
  });

  it("show the question once when the history holds it while its answer is still running", async () => {
    const { requests, answer } = await chatOf([]);
    ask(QUESTION.text);
    await wait();
    const { id } = await sentBy(requests[1]);
    const held = heldAnswer();
    await answer(held.response);
    await held.send({ type: "delta", text: "It is 48% " });

    await askAgain();
    await answer(history([{ ...QUESTION, id }]));
    const withTheQuestionStored = shown();
    await held.send({ type: "delta", text: "higher." });

    expect(withTheQuestionStored).toEqual([
      ASKED,
      ["Assistant", "It is 48% ", "Answering..."],
    ]);
    expect(shown()).toEqual([
      ASKED,
      ["Assistant", "It is 48% higher.", "Answering..."],
    ]);
  });

  it("drop an exchange that the history has held and no longer holds", async () => {
    const { requests, answer } = await chatOf([]);
    ask(QUESTION.text);
    await wait();
    const { id } = await sentBy(requests[1]);
    const held = heldAnswer();
    await answer(held.response);
    await held.send({ type: "done", message: { ...ANSWER, inReplyTo: id } });
    await answer(history(asStored(id)));
    const whileHeld = shown().length;

    await askAgain();
    await answer(history([]));

    expect(whileHeld).toBe(2);
    expect(screen.queryByRole("list", MESSAGES)).toBeNull();
    expect(screen.getByText("No messages yet.")).toBeVisible();
  });
});

describe("the list", () => {
  let height = 900;

  beforeEach(() => {
    height = 900;
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(
      () => height,
    );
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(300);
  });

  it("goes to its end when the user sends a message, and follows the answer while the user is there", async () => {
    const { answer } = await chatOf(HISTORY);
    const atFirst = list().scrollTop;

    height = 1000;
    ask(NEXT);
    await wait();
    const afterSending = list().scrollTop;
    const held = heldAnswer();
    await answer(held.response);
    height = 1100;
    await held.send({ type: "delta", text: "The June quarter " });

    expect({ atFirst, afterSending }).toEqual({
      atFirst: 900,
      afterSending: 1000,
    });
    expect(list().scrollTop).toBe(1100);
  });

  it("does not move a user who reads earlier messages while an answer grows, and goes to the end at the next message of the user", async () => {
    const { requests, answer } = await chatOf(HISTORY);
    ask(NEXT);
    await wait();
    const { id } = await sentBy(requests[1]);
    const held = heldAnswer();
    await answer(held.response);

    list().scrollTop = 100;
    fireEvent.scroll(list());
    height = 1200;
    await held.send({ type: "delta", text: "The June quarter " });
    const whileReading = list().scrollTop;
    await held.send({ type: "done", message: { ...ANSWER, inReplyTo: id } });
    const whenWhole = list().scrollTop;
    height = 1300;
    ask(QUESTION.text);
    await wait();

    expect({ whileReading, whenWhole }).toEqual({
      whileReading: 100,
      whenWhole: 100,
    });
    expect(list().scrollTop).toBe(1300);
  });
});
