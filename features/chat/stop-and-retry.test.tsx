// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import {
  ANSWER,
  ask,
  field,
  heldAnswer,
  history,
  list,
  MOCK_ANSWER,
  mockWith,
  page,
  posts,
  QUESTION,
  refusal,
  shown,
} from "@/features/chat/test-kit";
import type { ChatMessage, ChatMessageInput } from "@/lib/api/client";
import {
  problem,
  server,
  wait,
  waitForTheMock,
} from "@/lib/mock-api/component-test-kit";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";
import { BASE_URL, openMock } from "@/lib/mock-api/test-kit";

const { answerMs, pieceMs } = MOCK_TIMING;
const TO_THE_END = pieceMs * 20;
const MESSAGES_URL = `${BASE_URL}/cases/demo/chat/messages`;

const FAILED = "The answer was not completed.";
const PART = "It is 48% ";
const NEXT = "And the superannuation?";
const TRY_AGAIN = { name: "Try again" };
const ASKED = ["You", QUESTION.text];
const ANSWERING = ["Assistant", "Answering..."];
const WHOLE = [ASKED, ["Assistant", ANSWER.text]];
const PROBLEM = {
  title: "The answer failed",
  status: 500,
  code: "answer-failed",
} as const;

type Server = ReturnType<typeof server>;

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
  const view = render(page(kit.api));
  await waitForTheMock();
  return { ...kit, view };
}

// A question whose answer has brought one piece and is still running.
async function answering() {
  const kit = await chatOf([]);
  ask(QUESTION.text);
  await wait();
  const { id } = await sentBy(kit.requests[1]);
  const held = heldAnswer();
  await kit.answer(held.response);
  await held.send({ type: "delta", text: PART });
  return { ...kit, held, id };
}

// A question whose answer has failed with one piece, and the answer for the
// history that the page asked for then.
async function failed() {
  const kit = await answering();
  await kit.held.send({ type: "error", problem: PROBLEM });
  await kit.answer(history([{ ...QUESTION, id: kit.id }]));
  return kit;
}

async function sentBy(request: Request): Promise<ChatMessageInput> {
  return (await request.json()) as ChatMessageInput;
}

function button(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

function message(index: number) {
  const item = within(list()).getAllByRole("listitem").at(index);
  if (item === undefined) throw new Error("The list has no such message.");
  return within(item);
}

function tryAgain(): void {
  fireEvent.click(button("Try again"));
}

function asked(request: Request): string {
  return `${request.method} ${request.url}`;
}

describe("Stop", () => {
  it("cancels the request, marks the part that came as stopped, says so, and lets a new message be sent at once", async () => {
    const { requests } = await answering();

    fireEvent.click(button("Stop"));
    await wait();
    const stopped = {
      cancelled: requests[1].signal.aborted,
      part: message(1).queryByText("It is 48%") !== null,
      mark: message(1).queryByText("Stopped") !== null,
      tryAgain: message(1).queryAllByRole("button", TRY_AGAIN).length,
      said: screen.getByRole("status").textContent,
      alerts: screen.queryAllByRole("alert").length,
    };
    ask(NEXT);
    await wait();

    expect(stopped).toEqual({
      cancelled: true,
      part: true,
      mark: true,
      tryAgain: 1,
      said: "Answer stopped.",
      alerts: 0,
    });
    expect(posts(requests)).toHaveLength(2);
    expect(shown().slice(2)).toEqual([["You", NEXT], ANSWERING]);
    expect(message(1).getByText("Stopped")).toBeVisible();
    expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
  });

  it("before the API has answered leaves the question on the screen, marked as stopped, and a reload does not bring it back", async () => {
    const { storage, view } = await demoChat();

    ask(QUESTION.text);
    await wait(answerMs / 2);
    fireEvent.click(button("Stop"));
    await wait();
    await waitForTheMock();
    const afterStop = {
      question: shown()[0],
      mark: message(1).queryByText("Stopped") !== null,
      tryAgain: message(1).queryAllByRole("button", TRY_AGAIN).length,
      stored: storage.read().messages.length,
    };
    view.unmount();
    getQueryClient().clear();
    render(page(openMock().api));
    await waitForTheMock();

    expect(afterStop).toEqual({
      question: ASKED,
      mark: true,
      tryAgain: 1,
      stored: 0,
    });
    expect(screen.getByText("No messages yet.")).toBeVisible();
  });
});

describe("a failure", () => {
  const withAPart = async (
    { answer }: Server,
    end: "error" | "close" | "break",
  ) => {
    const held = heldAnswer();
    await answer(held.response);
    await held.send({ type: "delta", text: PART });
    if (end === "error") await held.send({ type: "error", problem: PROBLEM });
    if (end === "close") await held.close();
    if (end === "break") await held.breakOff();
  };

  it.each([
    ["an error event", (kit: Server) => withAPart(kit, "error")],
    [
      "a stream that ends without done",
      (kit: Server) => withAPart(kit, "close"),
    ],
    [
      "a connection lost in the middle",
      (kit: Server) => withAPart(kit, "break"),
    ],
  ])(
    "keeps the part that came and is an alert with Try again: %s",
    async (_case, fail) => {
      const kit = await chatOf([]);
      ask(QUESTION.text);
      await wait();

      await fail(kit);

      expect(message(1).getByText("It is 48%")).toBeVisible();
      expect(message(1).getByRole("alert")).toHaveTextContent(FAILED);
      expect(message(1).getByRole("button", TRY_AGAIN)).toBeVisible();
      expect(button("Send")).toBeVisible();
      expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
    },
  );

  it.each([
    ["a request that got no answer", () => new TypeError("Failed to fetch")],
    ["a status the spec does not name", () => problem(500)],
    ["a refusal of the contract", () => refusal(409, "answer-in-progress")],
    ["a request that is not valid", () => refusal(400, "invalid-request")],
  ])(
    "is an alert with Try again under the question, with no part: %s",
    async (_case, failure) => {
      const { answer } = await chatOf([]);
      ask(QUESTION.text);
      await wait();

      await answer(failure());

      expect(shown()[0]).toEqual(ASKED);
      expect(shown()[1]).toEqual(["Assistant", `${FAILED}Try again`]);
      expect(message(1).getByRole("alert")).toHaveTextContent(FAILED);
      expect(button("Send")).toBeVisible();
    },
  );
});

describe("Try again", () => {
  it("stands under the last question only", async () => {
    const { answer } = await answering();
    fireEvent.click(button("Stop"));
    await wait();
    await answer(history([]));

    ask(NEXT);
    await wait();
    await answer(problem(500));

    expect(message(1).getByText("Stopped")).toBeVisible();
    expect(message(1).queryByRole("button", TRY_AGAIN)).toBeNull();
    expect(message(3).getByRole("alert")).toHaveTextContent(FAILED);
    expect(screen.getAllByRole("button", TRY_AGAIN)).toHaveLength(1);
    expect(message(3).getByRole("button", TRY_AGAIN)).toBeVisible();
  });

  it("stands under a last question that the history holds with no answer, as after a reload, and asks for the answer by the id of the question", async () => {
    const { requests, answer } = await chatOf([QUESTION]);
    const afterTheReload = shown();

    tryAgain();
    await wait();
    const atOnce = shown();
    const held = heldAnswer();
    await answer(held.response);
    await held.send({ type: "done", message: ANSWER });

    expect(afterTheReload).toEqual([
      ASKED,
      ["Assistant", "This question has no answer yet.Try again"],
    ]);
    expect(asked(requests[1])).toBe(
      `POST ${MESSAGES_URL}/${QUESTION.id}/answer`,
    );
    expect(await requests[1].text()).toBe("");
    expect(atOnce).toEqual([ASKED, ANSWERING]);
    expect(shown()).toEqual(WHOLE);
  });

  it("brings an answer that takes the place of the part that came, and stores no second question", async () => {
    const { requests, answer, id } = await failed();

    tryAgain();
    await wait();
    const atOnce = shown();
    const again = heldAnswer();
    await answer(again.response);
    await again.send({ type: "delta", text: "Motor vehicle " });

    expect(atOnce).toEqual([ASKED, ANSWERING]);
    expect(shown()).toEqual([
      ASKED,
      ["Assistant", "Motor vehicle ", "Answering..."],
    ]);
    expect(requests.slice(1).map(asked)).toEqual([
      `POST ${MESSAGES_URL}`,
      `GET ${MESSAGES_URL}`,
      `POST ${MESSAGES_URL}/${id}/answer`,
    ]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sends the question again, with the same id, after a 404 with message-not-found", async () => {
    const { requests, answer } = await chatOf([]);
    ask(QUESTION.text);
    await wait();
    const { id } = await sentBy(requests[1]);
    await answer(new TypeError("Failed to fetch"));
    await answer(history([]));

    tryAgain();
    await wait();
    await answer(refusal(404, "message-not-found"));
    const held = heldAnswer();
    await answer(held.response);
    await held.send({ type: "done", message: { ...ANSWER, inReplyTo: id } });

    expect(requests.slice(3).map(asked)).toEqual([
      `POST ${MESSAGES_URL}/${id}/answer`,
      `POST ${MESSAGES_URL}`,
      `GET ${MESSAGES_URL}`,
    ]);
    expect(await sentBy(requests[4])).toEqual({ id, text: QUESTION.text });
    expect(shown()).toEqual(WHOLE);
  });

  it.each([
    ["a 404 with another code", () => refusal(404, "case-not-found")],
    [
      "a 409 of an answer in progress",
      () => refusal(409, "answer-in-progress"),
    ],
    ["a status the spec does not name", () => problem(500)],
    ["a request that got no answer", () => new TypeError("Failed to fetch")],
  ])(
    "does not send the question again after %s: the failure stays",
    async (_case, refused) => {
      const { requests, answer } = await failed();

      tryAgain();
      await wait();
      await answer(refused());

      expect(
        requests.filter((request) => asked(request) === `POST ${MESSAGES_URL}`),
      ).toHaveLength(1);
      expect(message(1).getByRole("alert")).toHaveTextContent(FAILED);
      expect(message(1).getByRole("button", TRY_AGAIN)).toBeVisible();
    },
  );

  it("reads the answer from the history after a 409 with answer-exists, and says it once", async () => {
    const { requests, answer, id } = await failed();

    tryAgain();
    await wait();
    await answer(refusal(409, "answer-exists"));
    const whileReading = shown();
    await answer(
      history([
        { ...QUESTION, id },
        { ...ANSWER, inReplyTo: id },
      ]),
    );

    expect(whileReading).toEqual([ASKED, ANSWERING]);
    expect(shown()).toEqual(WHOLE);
    expect(asked(requests.at(-1) ?? requests[0])).toBe(`GET ${MESSAGES_URL}`);
    expect(posts(requests)).toHaveLength(2);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(
      `Assistant: ${ANSWER.text.replace("\n", " ")}`,
    );
  });

  it("lets go at once when Stop is pressed while the history is read after a 409 with answer-exists, and the history that comes late leaves the next question alone", async () => {
    const { requests, answer, id } = await failed();
    tryAgain();
    await wait();
    await answer(refusal(409, "answer-exists"));

    fireEvent.click(button("Stop"));
    await wait();
    const afterStop = {
      mark: message(1).queryByText("Stopped") !== null,
      said: screen.getByRole("status").textContent,
      asked: requests.map(asked).slice(3),
    };
    ask(NEXT);
    await wait();
    const afterTheQuestion = {
      asked: requests.map(asked).slice(5),
      field: field().value,
    };
    await answer(
      history([
        { ...QUESTION, id },
        { ...ANSWER, inReplyTo: id },
      ]),
    );
    const afterTheLateHistory = {
      shown: shown(),
      said: screen.getByRole("status").textContent,
    };
    const next = heldAnswer();
    await answer(next.response);
    await next.send({ type: "delta", text: "It was paid " });

    expect(afterStop).toEqual({
      mark: true,
      said: "Answer stopped.",
      asked: [`POST ${MESSAGES_URL}/${id}/answer`, `GET ${MESSAGES_URL}`],
    });
    expect(afterTheQuestion).toEqual({
      asked: [`POST ${MESSAGES_URL}`],
      field: "",
    });
    expect(afterTheLateHistory).toEqual({
      shown: [...WHOLE, ["You", NEXT], ANSWERING],
      said: "Answer stopped.",
    });
    expect(shown()).toEqual([
      ...WHOLE,
      ["You", NEXT],
      ["Assistant", "It was paid ", "Answering..."],
    ]);
  });

  it("keeps the failure with Try again when the history cannot be read after a 409 with answer-exists", async () => {
    const { answer } = await failed();

    tryAgain();
    await wait();
    await answer(refusal(409, "answer-exists"));
    await answer(problem(500));

    expect(shown()[0]).toEqual(ASKED);
    expect(message(1).getByRole("alert")).toHaveTextContent(FAILED);
    expect(message(1).getByRole("button", TRY_AGAIN)).toBeVisible();
  });

  it("puts the focus in the message field, and the answer that ends later takes it from no other control", async () => {
    const kit = server();
    render(
      <>
        {page(kit.api)}
        <button type="button">Sign out</button>
      </>,
    );
    await kit.answer(history([QUESTION]));
    button("Try again").focus();

    tryAgain();
    const afterThePress = document.activeElement === field();
    button("Sign out").focus();
    await wait();
    const held = heldAnswer();
    await kit.answer(held.response);
    await held.send({ type: "done", message: ANSWER });

    expect(afterThePress).toBe(true);
    expect(shown()).toEqual(WHOLE);
    expect(button("Sign out")).toHaveFocus();
  });
});

describe("with the mock of the demo", () => {
  const STORED_ONCE = ["user", "assistant"];
  const ANSWERED = [ASKED, ["Assistant", MOCK_ANSWER]];

  it("Try again after Stop in the middle of an answer brings the whole answer and stores the question once", async () => {
    const { storage } = await demoChat();
    ask(QUESTION.text);
    await wait(answerMs + pieceMs);
    fireEvent.click(button("Stop"));
    await wait();
    await waitForTheMock();
    const stopped = storage.read().messages.map(({ role }) => role);

    tryAgain();
    await wait(answerMs + TO_THE_END);
    await waitForTheMock();

    expect(stopped).toEqual(["user"]);
    expect(shown()).toEqual(ANSWERED);
    expect(storage.read().messages.map(({ role }) => role)).toEqual(
      STORED_ONCE,
    );
  });

  it("Try again after Stop before the API took the message sends it with its id, once", async () => {
    const { requests, storage } = await demoChat();
    ask(QUESTION.text);
    await wait(answerMs / 2);
    fireEvent.click(button("Stop"));
    await wait();
    await waitForTheMock();

    tryAgain();
    await wait(answerMs);
    await wait(answerMs + TO_THE_END);
    await waitForTheMock();

    const [first, , second] = posts(requests);
    expect(posts(requests).map(asked)).toEqual([
      `POST ${MESSAGES_URL}`,
      expect.stringMatching(/\/answer$/) as string,
      `POST ${MESSAGES_URL}`,
    ]);
    expect((await sentBy(second)).id).toBe((await sentBy(first)).id);
    expect(shown()).toEqual(ANSWERED);
    expect(storage.read().messages.map(({ role }) => role)).toEqual(
      STORED_ONCE,
    );
  });

  it("a failed answer of the mock is an alert, and Try again brings the whole answer", async () => {
    const { mock, storage } = await demoChat();
    mock.failNextAnswer();
    ask(QUESTION.text);
    await wait(answerMs + pieceMs * 2);
    await waitForTheMock();
    const afterTheFailure = {
      alert: message(1).getByRole("alert").textContent,
      stored: storage.read().messages.map(({ role }) => role),
    };

    tryAgain();
    await wait(answerMs + TO_THE_END);
    await waitForTheMock();

    expect(afterTheFailure).toEqual({ alert: FAILED, stored: ["user"] });
    expect(shown()).toEqual(ANSWERED);
    expect(storage.read().messages.map(({ role }) => role)).toEqual(
      STORED_ONCE,
    );
  });

  it.each([
    [
      "a reset",
      ({ api }: ReturnType<typeof mockWith>) => {
        void api.resetDemo();
      },
    ],
    [
      "the end of the session",
      ({ mock }: ReturnType<typeof mockWith>) => {
        mock.close();
      },
    ],
  ])(
    "an answer that is cancelled by %s shows no error",
    async (_case, cancel) => {
      const kit = await demoChat();
      ask(QUESTION.text);
      await wait(answerMs + pieceMs);
      const wasRunning = shown()[1].at(-1);

      cancel(kit);
      await wait();

      expect(wasRunning).toBe("Answering...");
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByText("Stopped")).toBeNull();
      expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
      expect(button("Send")).toBeVisible();
    },
  );
});
