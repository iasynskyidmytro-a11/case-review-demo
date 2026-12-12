// @vitest-environment jsdom
import {
  type BoundFunctions,
  fireEvent,
  type queries,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import { QueryProvider } from "@/app/cases/query-provider";
import { Chat } from "@/features/chat/chat";
import { ChatSession } from "@/features/chat/chat-session";
import {
  AS_SHOWN,
  ask,
  field,
  HISTORY,
  heldAnswer,
  history,
  MOCK_ANSWER,
  mockWith,
  QUESTION,
  shown,
  type,
} from "@/features/chat/test-kit";
import { DemoControls } from "@/features/demo-controls/demo-controls";
import { type ApiClient, createApiClient } from "@/lib/api/client";
import { ApiClientProvider } from "@/lib/api/provider";
import { CHAT_JOKES } from "@/lib/demo-data/fixtures";
import {
  problem,
  wait,
  waitForTheMock,
} from "@/lib/mock-api/component-test-kit";
import { MOCK_TIMING, type MockApi } from "@/lib/mock-api/mock-api";
import { MockSwitchesProvider } from "@/lib/mock-api/switches";
import { BASE_URL, openMock } from "@/lib/mock-api/test-kit";

const { answerMs, pieceMs, slowAnswerMs, slowPieceMs } = MOCK_TIMING;
const TO_THE_END = pieceMs * 80;
const DEMO_CONTROLS = { name: "Demo controls" };
const TRY_AGAIN = { name: "Try again" };
const NEXT = "And the superannuation?";
const DRAFT = "What about the loan to a director?";
const EMPTY = "No messages yet.";
const RESET = "The demo was reset.";
const ASKED = ["You", QUESTION.text];
const ANSWERED = [ASKED, ["Assistant", MOCK_ANSWER]];
const NO_CONTENT = () => new Response(null, { status: 204 });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

function page(api: ApiClient, mock: MockApi) {
  return (
    <QueryProvider>
      <ApiClientProvider client={api}>
        <MockSwitchesProvider source={{ peek: () => mock, open: () => mock }}>
          <DemoControls />
          <ChatSession caseId="demo">
            <Chat />
          </ChatSession>
        </MockSwitchesProvider>
      </ApiClientProvider>
    </QueryProvider>
  );
}

async function demoChat() {
  const kit = mockWith([]);
  render(page(kit.api, kit.mock));
  await waitForTheMock();
  return kit;
}

// A server whose answers a test gives in any order. The switches of the
// panel are those of a mock that answers nothing here.
function serverInAnyOrder() {
  const requests: Request[] = [];
  const answers: ((answer: Response) => void)[] = [];
  const api = createApiClient({
    baseUrl: BASE_URL,
    transport: (request) => {
      requests.push(request);
      return new Promise<Response>((resolve) => {
        answers.push(resolve);
      });
    },
  });
  render(page(api, openMock().mock));
  return {
    requests,
    answer: async (index: number, given: Response) => {
      answers[index](given);
      await wait();
    },
  };
}

// While the panel is open the rest of the page is out of reach, so a test
// looks at the chat after it has closed the panel.
function inThePanel<T>(look: (panel: BoundFunctions<typeof queries>) => T): T {
  fireEvent.click(screen.getByRole("button", DEMO_CONTROLS));
  const found = look(within(screen.getByRole("dialog", DEMO_CONTROLS)));
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  return found;
}

function pressReset(): void {
  inThePanel((panel) => {
    fireEvent.click(panel.getByRole("button", { name: "Reset demo" }));
  });
}

function turn(name: string): void {
  inThePanel((panel) => {
    fireEvent.click(panel.getByRole("checkbox", { name }));
  });
}

function isOn(name: string): boolean {
  return inThePanel(
    (panel) => panel.getByRole<HTMLInputElement>("checkbox", { name }).checked,
  );
}

function saidOfTheReset(): string | null {
  return screen.getAllByRole("status")[0].textContent;
}

function saidOfTheChat(): string | null {
  return screen.getAllByRole("status")[1].textContent;
}

function button(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

function leftOfTheChat() {
  return {
    messages: screen.queryAllByRole("listitem").length,
    alerts: screen.queryAllByRole("alert").length,
    stopped: screen.queryAllByText("Stopped").length,
    tryAgain: screen.queryAllByRole("button", TRY_AGAIN).length,
    stop: screen.queryAllByRole("button", { name: "Stop" }).length,
    draft: field().value,
    said: saidOfTheChat(),
  };
}

const NOTHING = {
  messages: 0,
  alerts: 0,
  stopped: 0,
  tryAgain: 0,
  stop: 0,
  draft: "",
  said: "",
};

describe("Reset demo", () => {
  it("cancels an answer that is running with no error, and empties the chat at once: the history, the marks and the text being typed", async () => {
    const { storage } = await demoChat();
    ask(QUESTION.text);
    await wait(answerMs + TO_THE_END);
    await waitForTheMock();
    ask(NEXT);
    await wait(answerMs + pieceMs);
    fireEvent.click(button("Stop"));
    await wait();
    await waitForTheMock();
    ask(DRAFT);
    await wait(answerMs + pieceMs);
    type(DRAFT);
    const before = leftOfTheChat();

    pressReset();
    await wait();
    const atOnce = leftOfTheChat();
    await waitForTheMock();
    await waitForTheMock();

    expect(before).toMatchObject({
      messages: 6,
      stopped: 1,
      stop: 1,
      draft: DRAFT,
    });
    expect(atOnce).toEqual(NOTHING);
    expect(leftOfTheChat()).toEqual(NOTHING);
    expect(screen.getByText(EMPTY)).toBeVisible();
    expect(storage.read().messages).toEqual([]);
    expect(saidOfTheReset()).toBe(RESET);
  });

  it("clears a failed answer with its Try again", async () => {
    const { mock } = await demoChat();
    mock.failNextAnswer();
    ask(QUESTION.text);
    await wait(answerMs + pieceMs * 2);
    await waitForTheMock();
    const before = leftOfTheChat();

    pressReset();
    await waitForTheMock();
    await waitForTheMock();

    expect(before).toMatchObject({ messages: 2, alerts: 1, tryAgain: 1 });
    expect(leftOfTheChat()).toEqual(NOTHING);
    expect(saidOfTheReset()).toBe(RESET);
  });

  it("lets go of a running request that no mock cuts, with no error and no word of a stop", async () => {
    const { requests, answer } = serverInAnyOrder();
    await answer(0, history([]));
    ask(QUESTION.text);
    await wait();
    const held = heldAnswer();
    await answer(1, held.response);
    await held.send({ type: "delta", text: "It is 48% " });
    const running = shown();

    pressReset();
    await wait();

    expect(running).toEqual([
      ASKED,
      ["Assistant", "It is 48% ", "Answering..."],
    ]);
    expect(requests[1].signal.aborted).toBe(true);
    expect(leftOfTheChat()).toEqual(NOTHING);
  });

  it("shows no message of before it from the moment it is sent, and none comes back by an answer for the history that comes late", async () => {
    const { requests, answer } = serverInAnyOrder();
    await answer(0, history([QUESTION]));
    void getQueryClient().invalidateQueries();
    await wait();
    const before = { shown: shown(), tryAgain: leftOfTheChat().tryAgain };

    pressReset();
    await wait();
    const atOnce = leftOfTheChat();
    const sentByTheReset = requests
      .slice(2)
      .map(({ method, url }) => `${method} ${url}`);
    await answer(2, NO_CONTENT());
    await answer(requests.length - 1, history([]));
    const whenDone = saidOfTheReset();
    await answer(1, history(HISTORY));
    await answer(3, history(HISTORY));

    expect(before).toEqual({
      shown: [
        ASKED,
        ["Assistant", "This question has no answer yet.Try again"],
      ],
      tryAgain: 1,
    });
    expect(atOnce).toEqual(NOTHING);
    expect(sentByTheReset).toEqual([
      `POST ${BASE_URL}/demo/reset`,
      `GET ${BASE_URL}/cases/demo/chat/messages`,
    ]);
    expect(whenDone).toBe(RESET);
    expect(leftOfTheChat()).toEqual(NOTHING);
    expect(screen.getByText(EMPTY)).toBeVisible();
  });

  it("counts as not done when the history could not be asked for again", async () => {
    const { requests, answer } = serverInAnyOrder();
    await answer(0, history(HISTORY));

    pressReset();
    await wait();
    await answer(1, NO_CONTENT());
    await answer(requests.length - 1, problem(500));

    expect(saidOfTheReset()).toBe("The demo could not be reset.");
    expect(screen.queryByText(RESET)).toBeNull();
  });

  it("shows the messages that are still there when it could not be done", async () => {
    const { answer } = serverInAnyOrder();
    await answer(0, history(HISTORY));

    pressReset();
    await wait();
    const whileItRuns = leftOfTheChat().messages;
    await answer(1, problem(500));
    await answer(2, history(HISTORY));

    expect(whileItRuns).toBe(0);
    expect(saidOfTheReset()).toBe("The demo could not be reset.");
    expect(shown()).toEqual(AS_SHOWN);
  });
});

describe("the jokes of the demo", () => {
  it("start with the first one again after a reset", async () => {
    await demoChat();
    for (const question of ["joke", "Another joke"]) {
      ask(question);
      await wait(answerMs + TO_THE_END);
      await waitForTheMock();
    }
    const told = shown().map(([, text]) => text);

    pressReset();
    await waitForTheMock();
    await waitForTheMock();
    ask("Tell me a joke");
    await wait(answerMs + TO_THE_END);
    await waitForTheMock();

    expect(told).toEqual([
      "joke",
      CHAT_JOKES[0],
      "Another joke",
      CHAT_JOKES[1],
    ]);
    expect(shown()).toEqual([
      ["You", "Tell me a joke"],
      ["Assistant", CHAT_JOKES[0]],
    ]);
  });
});

describe("an exchange that is started while a reset is still running", () => {
  it("keeps its question, its answer and its state when the reset ends, and no message of before the reset stands beside it", async () => {
    const { mock, storage } = await demoChat();
    ask(QUESTION.text);
    await wait(answerMs + TO_THE_END);
    await waitForTheMock();
    mock.setSlow(true);

    pressReset();
    ask(NEXT);
    await wait(slowAnswerMs);
    await wait(1);
    await wait(slowPieceMs);
    const whileTheResetRuns = { reset: saidOfTheReset(), messages: shown() };
    await wait(slowAnswerMs);
    await wait(1);
    const whenTheResetIsDone = { reset: saidOfTheReset(), messages: shown() };
    await wait(slowPieceMs * 20);
    await wait(slowAnswerMs);
    await wait(1);

    expect(whileTheResetRuns.reset).toBe("");
    expect(whileTheResetRuns.messages[0]).toEqual(["You", NEXT]);
    expect(whileTheResetRuns.messages[1].at(-1)).toBe("Answering...");
    expect(whenTheResetIsDone.reset).toBe(RESET);
    expect(whenTheResetIsDone.messages).toHaveLength(2);
    expect(whenTheResetIsDone.messages[0]).toEqual(["You", NEXT]);
    expect(whenTheResetIsDone.messages[1].at(-1)).toBe("Answering...");
    expect(shown()).toEqual([
      ["You", NEXT],
      ["Assistant", expect.stringMatching(/^The June quarter/) as string],
    ]);
    expect(storage.read().messages.map(({ role }) => role)).toEqual([
      "user",
      "assistant",
    ]);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("Slow requests", () => {
  it("slow the pieces of an answer as well", async () => {
    await demoChat();
    turn("Slow requests");

    ask(QUESTION.text);
    await wait(slowAnswerMs + pieceMs * 3);
    const afterTheUsualTime = shown()[1];
    await wait(slowPieceMs);

    expect(afterTheUsualTime).toEqual(["Assistant", "Answering..."]);
    expect(shown()[1]).toHaveLength(3);
  });
});

describe("Fail next answer", () => {
  it("fails one answer after its first piece, turns itself off, and Try again brings the whole answer", async () => {
    const { storage } = await demoChat();
    turn("Fail next answer");
    const waiting = isOn("Fail next answer");

    ask(QUESTION.text);
    await wait(answerMs + pieceMs * 2);
    await waitForTheMock();
    const failed = {
      part: shown()[1][1],
      alerts: screen.getAllByRole("alert").map((alert) => alert.textContent),
      tryAgain: screen.getAllByRole("button", TRY_AGAIN).length,
      stored: storage.read().messages.map(({ role }) => role),
    };
    const afterTheFailure = isOn("Fail next answer");
    fireEvent.click(button("Try again"));
    await wait(answerMs + TO_THE_END);
    await waitForTheMock();

    expect(waiting).toBe(true);
    expect(MOCK_ANSWER.startsWith(failed.part ?? "?")).toBe(true);
    expect(failed).toMatchObject({
      alerts: ["The answer was not completed."],
      tryAgain: 1,
      stored: ["user"],
    });
    expect(afterTheFailure).toBe(false);
    expect(shown()).toEqual(ANSWERED);
    expect(storage.read().messages.map(({ role }) => role)).toEqual([
      "user",
      "assistant",
    ]);
  });

  it("can be turned off before it has happened, and leaves the failure of a save alone", async () => {
    const { mock } = await demoChat();
    turn("Fail next answer");
    turn("Fail next save");
    turn("Fail next answer");

    ask(QUESTION.text);
    await wait(answerMs + TO_THE_END);
    await waitForTheMock();

    expect(shown()).toEqual(ANSWERED);
    expect(mock.switches()).toEqual({
      slow: false,
      failsNextSave: true,
      failsNextAnswer: false,
    });
  });
});
