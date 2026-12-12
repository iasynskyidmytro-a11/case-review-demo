// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import { AnswerPrompts } from "@/features/chat/answer-prompts";
import { Chat } from "@/features/chat/chat";
import {
  ANSWER,
  ask,
  HISTORY,
  heldAnswer,
  history,
  list,
  page,
  QUESTION,
} from "@/features/chat/test-kit";
import type { ChatMessage, ChatMessageInput } from "@/lib/api/client";
import { startNewDataEpoch } from "@/lib/api/data-epoch";
import { server, wait } from "@/lib/mock-api/component-test-kit";

const COPY = { name: "Copy response" };
const REFUSED = "Couldn't copy. Try again.";
const PART = "It is 48% ";
const GREETING = "Ask me about this case.";
const TALK = ["Two people meet.", "", 'Ann: "Hello."', "They part."].join("\n");
const COPIED_MS = 2000;

const writeText = vi.fn<(text: string) => Promise<void>>();

function giveClipboard(): void {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
}

function takeClipboard(): void {
  Reflect.deleteProperty(navigator, "clipboard");
}

beforeEach(() => {
  vi.useFakeTimers();
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
  giveClipboard();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
  takeClipboard();
});

async function chatOf(messages: ChatMessage[], greeting?: string) {
  const kit = server();
  render(
    page(kit.api, {
      chat: (
        <AnswerPrompts
          of={() => []}
          speakersOf={(answer) => (answer === TALK ? ["Ann"] : [])}
          greeting={greeting}
        >
          <Chat />
        </AnswerPrompts>
      ),
    }),
  );
  await kit.answer(history(messages));
  return kit;
}

// A question whose answer has brought one piece and is still running.
async function answering() {
  const kit = await chatOf([]);
  ask(QUESTION.text);
  await wait();
  const { id } = (await kit.requests[1].json()) as ChatMessageInput;
  const held = heldAnswer();
  await kit.answer(held.response);
  await held.send({ type: "delta", text: PART });
  return { ...kit, held, id };
}

type Answering = Awaited<ReturnType<typeof answering>>;

function message(index: number) {
  const item = within(list()).getAllByRole("listitem").at(index);
  if (item === undefined) throw new Error("The list has no such message.");
  return within(item);
}

function copyOf(index: number): HTMLElement {
  return message(index).getByRole("button", COPY);
}

function withCopy(): boolean[] {
  return within(list())
    .getAllByRole("listitem")
    .map((item) => within(item).queryAllByRole("button", COPY).length === 1);
}

// The message of a copy that failed, with the place of each message.
function refusals(): (string | null)[] {
  return within(list())
    .getAllByRole("listitem")
    .map((item) => within(item).queryByRole("alert")?.textContent ?? null);
}

function said(): string | null {
  return screen.getByRole("status").textContent;
}

async function press(button: HTMLElement): Promise<void> {
  fireEvent.click(button);
  await wait();
}

describe("where the button that copies an answer is", () => {
  it("is on every message of the assistant that has text, also on the first one the chat is given, and on no message of the user", async () => {
    await chatOf(HISTORY, GREETING);

    expect(withCopy()).toEqual([true, false, true]);
    expect(copyOf(2)).toHaveAttribute("title", "Copy response");
    expect(copyOf(2)).toHaveAttribute("type", "button");
  });

  it("is not on a question that has no answer", async () => {
    await chatOf([QUESTION]);

    expect(
      message(1).getByText("This question has no answer yet."),
    ).toBeVisible();
    expect(withCopy()).toEqual([false, false]);
  });

  it("is not there while the answer comes, and is there when it has ended", async () => {
    const { held, id, answer } = await answering();
    const whileItComes = withCopy();

    await held.send({ type: "done", message: { ...ANSWER, inReplyTo: id } });
    await answer(
      history([
        { ...QUESTION, id },
        { ...ANSWER, inReplyTo: id },
      ]),
    );

    expect(whileItComes).toEqual([false, false]);
    expect(withCopy()).toEqual([false, true]);
  });
});

describe("what the button copies", () => {
  it.each([
    ["a plain answer", ANSWER.text],
    ["an answer that is shown as a dialogue", TALK],
  ])(
    "is the whole text of %s, with its line breaks and nothing else",
    async (_, text) => {
      await chatOf([QUESTION, { ...ANSWER, text }]);

      await press(copyOf(1));

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText).toHaveBeenCalledWith(text);
    },
  );

  it.each([
    [
      "was stopped",
      async () => {
        fireEvent.click(screen.getByRole("button", { name: "Stop" }));
        await wait();
      },
    ],
    [
      "has failed",
      async ({ held, id, answer }: Answering) => {
        await held.breakOff();
        await answer(history([{ ...QUESTION, id }]));
      },
    ],
  ])("is the part that came of an answer that %s", async (_, end) => {
    const kit = await answering();
    await end(kit);

    await press(copyOf(1));

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(PART);
  });
});

describe("a copy that worked", () => {
  it("shows a tick and the name 'Copied' for two seconds, is said, and leaves the focus on the button", async () => {
    await chatOf(HISTORY);
    const button = copyOf(1);
    const picture = button.innerHTML;
    button.focus();

    await press(button);
    const copied = {
      name: button.getAttribute("aria-label"),
      tooltip: button.title,
      tick: button.innerHTML !== picture,
      said: said(),
    };
    await wait(COPIED_MS - 1);
    const atTheLastMoment = button.getAttribute("aria-label");
    await wait(1);

    expect(copied).toEqual({
      name: "Copied",
      tooltip: "Copied",
      tick: true,
      said: "Copied.",
    });
    expect(atTheLastMoment).toBe("Copied");
    expect(button).toHaveAccessibleName("Copy response");
    expect(button).toHaveAttribute("title", "Copy response");
    expect(button.innerHTML).toBe(picture);
    expect(button).toHaveFocus();
  });

  it("counts the two seconds from the last press", async () => {
    await chatOf(HISTORY);
    const button = copyOf(1);

    await press(button);
    await wait(COPIED_MS - 500);
    await press(button);
    await wait(500);
    const twoSecondsAfterTheFirst = button.getAttribute("aria-label");
    await wait(COPIED_MS - 500);

    expect(twoSecondsAfterTheFirst).toBe("Copied");
    expect(button).toHaveAccessibleName("Copy response");
  });

  it("is reached with Tab and made with Enter and with the space bar", async () => {
    await chatOf(HISTORY);
    // The keys of the test tool wait for the real clock, and the tool puts
    // a clipboard of its own into the page.
    vi.useRealTimers();
    const user = userEvent.setup();

    await user.tab();
    await user.tab();
    const reached = document.activeElement;
    await user.keyboard("{Enter}");
    const byEnter = await navigator.clipboard.readText();
    await navigator.clipboard.writeText("");
    await user.keyboard(" ");

    expect(reached).toBe(
      message(1).getByRole("button", { name: /^Cop(y response|ied)$/ }),
    );
    expect(byEnter).toBe(ANSWER.text);
    expect(await navigator.clipboard.readText()).toBe(ANSWER.text);
    expect(reached).toHaveFocus();
  });
});

describe("a copy that the browser refuses", () => {
  it.each([
    [
      "the browser says no",
      () => {
        writeText.mockRejectedValueOnce(
          new DOMException("Not allowed.", "NotAllowedError"),
        );
      },
    ],
    ["the page has no clipboard", takeClipboard],
  ])(
    "shows no tick when %s, says so in an alert under the line of the button, keeps the focus, and can be tried again",
    async (_, refuse) => {
      await chatOf(HISTORY);
      const button = copyOf(1);
      const picture = button.innerHTML;
      button.focus();
      refuse();

      await press(button);
      const refused = {
        name: button.getAttribute("aria-label"),
        tooltip: button.title,
        tick: button.innerHTML !== picture,
        alerts: refusals(),
        inTheStatusLine: said(),
        focused: document.activeElement === button,
      };
      giveClipboard();
      await press(button);

      expect(refused).toEqual({
        name: "Copy response",
        tooltip: "Copy response",
        tick: false,
        alerts: [null, REFUSED],
        inTheStatusLine: "",
        focused: true,
      });
      expect(button).toHaveAccessibleName("Copied");
      expect(refusals()).toEqual([null, null]);
      expect(said()).toBe("Copied.");
      expect(button).toHaveFocus();
    },
  );

  it("takes away at once the tick of a copy before it, and what was said of that copy", async () => {
    await chatOf(HISTORY);
    const button = copyOf(1);
    await press(button);
    writeText.mockRejectedValueOnce(new Error("Refused."));

    await press(button);

    expect(button).toHaveAccessibleName("Copy response");
    expect(refusals()).toEqual([null, REFUSED]);
    expect(said()).toBe("");
  });

  it("has its message anew for each refusal, under the answer that was pressed last, until a copy works", async () => {
    await chatOf([
      ...HISTORY,
      { ...QUESTION, id: "7c1e4b90-3a2d-4f58-8e6b-0d9a5c2f1b34" },
      {
        ...ANSWER,
        id: "b4a8d3e2-6f17-4c09-a5d1-9e2c7f0b8a65",
        text: "Paid in full.",
        inReplyTo: "7c1e4b90-3a2d-4f58-8e6b-0d9a5c2f1b34",
      },
    ]);
    writeText.mockRejectedValue(new Error("Refused."));

    await press(copyOf(1));
    const first = message(1).getByRole("alert");
    await press(copyOf(1));
    const second = message(1).getByRole("alert");
    await press(copyOf(3));
    const underTheLast = refusals();
    writeText.mockResolvedValue(undefined);
    await press(copyOf(1));

    expect(second).not.toBe(first);
    expect(underTheLast).toEqual([null, null, null, REFUSED]);
    expect(refusals()).toEqual([null, null, null, null]);
  });

  it("has no message when its answer is asked for again, also when that answer has come", async () => {
    const kit = await answering();
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    await wait();
    await kit.answer(history([{ ...QUESTION, id: kit.id }]));
    writeText.mockRejectedValueOnce(new Error("Refused."));
    await press(copyOf(1));
    const afterTheRefusal = refusals();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await wait();
    const whileItComes = refusals();
    const again = heldAnswer();
    await kit.answer(again.response);
    await again.send({
      type: "done",
      message: { ...ANSWER, inReplyTo: kit.id },
    });

    expect(afterTheRefusal).toEqual([null, REFUSED]);
    expect(whileItComes).toEqual([null, null]);
    expect(withCopy()).toEqual([false, true]);
    expect(refusals()).toEqual([null, null]);
  });
});

describe("what is said about a copy", () => {
  it("is said again in an element of its own for the same result, gives way to an answer that ends later, and takes its place after that", async () => {
    const { requests, answer } = await chatOf(HISTORY);
    const status = screen.getByRole("status");
    const button = copyOf(1);

    await press(button);
    const first = status.firstElementChild;
    await press(button);
    const second = status.firstElementChild;
    ask("And the superannuation?");
    await wait();
    const { id } = (await requests[1].json()) as ChatMessageInput;
    const held = heldAnswer();
    await answer(held.response);
    await held.send({
      type: "done",
      message: {
        ...ANSWER,
        id: "5d2f8c07-1b9e-4a63-9c4d-2e7a0b6f3d18",
        text: "Paid in full.",
        inReplyTo: id,
      },
    });
    const afterTheAnswer = status.textContent;
    await press(button);

    expect([first?.textContent, second?.textContent]).toEqual([
      "Copied.",
      "Copied.",
    ]);
    expect(second).not.toBe(first);
    expect(afterTheAnswer).toBe("Assistant: Paid in full.");
    expect(status.textContent).toBe("Copied.");
  });
});

describe("a reset of the data", () => {
  type Kit = Awaited<ReturnType<typeof chatOf>>;

  // The first message of the chat stays through a reset, so it is the one
  // that could keep what was shown of a copy.
  async function reset({ answer }: Kit): Promise<void> {
    act(() => {
      startNewDataEpoch();
    });
    await wait();
    await answer(history([]));
  }

  it("takes away the message of a copy that was refused", async () => {
    const kit = await chatOf(HISTORY, GREETING);
    writeText.mockRejectedValueOnce(new Error("Refused."));
    await press(copyOf(0));
    const before = refusals();

    await reset(kit);

    expect(before).toEqual([REFUSED, null, null]);
    expect(refusals()).toEqual([null]);
  });

  it("takes away the tick of a copy and what was said of it", async () => {
    const kit = await chatOf(HISTORY, GREETING);
    const button = copyOf(0);
    await press(button);
    const before = { name: button.getAttribute("aria-label"), said: said() };

    await reset(kit);

    expect(before).toEqual({ name: "Copied", said: "Copied." });
    expect(copyOf(0)).toHaveAttribute("title", "Copy response");
    expect(said()).toBe("");
  });

  it.each([
    ["works", true],
    ["is refused", false],
  ])(
    "shows nothing of a copy that was pressed before it and %s after it",
    async (_, works) => {
      const kit = await chatOf(HISTORY, GREETING);
      let end: (works: boolean) => void = () => undefined;
      writeText.mockReturnValueOnce(
        new Promise<void>((resolve, reject) => {
          end = (copied) => {
            if (copied) resolve();
            else reject(new Error("Refused."));
          };
        }),
      );
      fireEvent.click(copyOf(0));
      await wait();

      await reset(kit);
      end(works);
      await wait();

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(copyOf(0)).toHaveAttribute("title", "Copy response");
      expect(refusals()).toEqual([null]);
      expect(said()).toBe("");
    },
  );
});
