import { describe, expect, it } from "vitest";
import {
  type Change,
  type Exchange,
  exchangesAfter,
  shownMessages,
} from "@/features/chat/exchanges";
import type { ChatMessage } from "@/lib/api/client";

const QUESTION = {
  id: "3f0c1c5e-8a55-4d0b-9b1e-0d6c1a2f4e10",
  text: "Why is the motor vehicle figure flagged?",
};
const OTHER_QUESTION = {
  id: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  text: "And the superannuation?",
};

const STORED_QUESTION: ChatMessage = {
  ...QUESTION,
  role: "user",
  createdAt: "2025-08-14T03:21:05.000Z",
};
const STORED_ANSWER: ChatMessage = {
  id: "9a7b2d14-55c3-4f6e-8d21-7b3e5c9f0a42",
  role: "assistant",
  text: "It is 48% higher than last year.",
  createdAt: "2025-08-14T03:21:09.000Z",
  inReplyTo: QUESTION.id,
};

const ASKED: Change = { type: "asked", question: QUESTION, run: 1 };
const A_PART: Change = { type: "piece", run: 1, text: "It is " };

function after(...changes: Change[]): Exchange[] {
  return changes.reduce(exchangesAfter, []);
}

function ended(state: "stopped" | "failed" | "cancelled", run = 1): Change {
  return { type: "ended", run, end: { state } };
}

describe("an exchange", () => {
  it("starts with no text, and joins the pieces of its request in order", () => {
    expect(
      after(ASKED, A_PART, { type: "piece", run: 1, text: "48% higher." }),
    ).toEqual([
      {
        question: QUESTION,
        text: "It is 48% higher.",
        state: "running",
        run: 1,
        held: false,
      },
    ]);
  });

  it("takes the text of `done` for the whole answer", () => {
    const [exchange] = after(ASKED, A_PART, {
      type: "ended",
      run: 1,
      end: { state: "done", text: STORED_ANSWER.text },
    });

    expect(exchange).toMatchObject({ state: "done", text: STORED_ANSWER.text });
  });

  it.each(["stopped", "failed"] as const)(
    "keeps the part that came when it has %s",
    (state) => {
      expect(after(ASKED, A_PART, ended(state))).toMatchObject([
        { state, text: "It is " },
      ]);
    },
  );

  it("is not changed by an event that comes after its end, nor by an event of another request", () => {
    const late = after(
      ASKED,
      A_PART,
      ended("stopped"),
      { type: "piece", run: 1, text: "late" },
      { type: "ended", run: 1, end: { state: "done", text: "The whole" } },
    );
    const foreign = after(
      ASKED,
      A_PART,
      { type: "piece", run: 2, text: "of another request" },
      ended("failed", 2),
    );

    expect(late).toMatchObject([{ state: "stopped", text: "It is " }]);
    expect(foreign).toMatchObject([{ state: "running", text: "It is " }]);
  });

  it("takes a new request when it is asked again: the part that came goes, and an event of the earlier request changes nothing", () => {
    const again = after(
      ASKED,
      A_PART,
      ended("failed"),
      { type: "asked", question: QUESTION, run: 2 },
      { type: "piece", run: 1, text: "of the earlier request" },
      ended("stopped", 1),
      { type: "piece", run: 2, text: "Motor " },
    );

    expect(again).toEqual([
      {
        question: QUESTION,
        text: "Motor ",
        state: "running",
        run: 2,
        held: false,
      },
    ]);
  });

  it("is gone after a reset, and an event of its request changes nothing then", () => {
    expect(
      after(
        ASKED,
        A_PART,
        { type: "reset" },
        { type: "piece", run: 1, text: "late" },
        ended("failed"),
      ),
    ).toEqual([]);
  });

  it("is dropped when its request was cancelled", () => {
    expect(after(ASKED, A_PART, ended("cancelled"))).toEqual([]);
  });

  it("stays while the history does not hold its question, and is dropped when the history has held it and no longer does", () => {
    const notHeld = after(ASKED, { type: "history", messages: [] });
    const held = after(ASKED, { type: "history", messages: [STORED_QUESTION] });
    const lost = exchangesAfter(held, { type: "history", messages: [] });

    expect(notHeld).toMatchObject([{ held: false }]);
    expect(held).toMatchObject([{ held: true }]);
    expect(lost).toEqual([]);
  });
});

describe("the messages on the screen", () => {
  const QUESTION_KEY = QUESTION.id;
  const ANSWER_KEY = `${QUESTION.id}/answer`;
  const AGAIN = { retry: QUESTION };

  it("are the history in its order when the page has no exchanges", () => {
    expect(shownMessages([STORED_QUESTION, STORED_ANSWER], [])).toEqual([
      { key: QUESTION_KEY, role: "user", text: QUESTION.text },
      { key: ANSWER_KEY, role: "assistant", text: STORED_ANSWER.text },
    ]);
  });

  it("hold a question the history does not have, with the answer that is running", () => {
    expect(shownMessages([], after(ASKED))).toEqual([
      { key: QUESTION_KEY, role: "user", text: QUESTION.text },
      { key: ANSWER_KEY, role: "assistant", text: "", state: "running" },
    ]);
  });

  it("hold the question once when the history has it, with the part of the answer the page has", () => {
    expect(shownMessages([STORED_QUESTION], after(ASKED, A_PART))).toEqual([
      { key: QUESTION_KEY, role: "user", text: QUESTION.text },
      { key: ANSWER_KEY, role: "assistant", text: "It is ", state: "running" },
    ]);
  });

  it("hold the answer of the history in place of the one of the page, once and under the same key", () => {
    const whole = after(ASKED, {
      type: "ended",
      run: 1,
      end: { state: "done", text: "The text of the page" },
    });

    expect(shownMessages([STORED_QUESTION], whole)[1]).toEqual({
      key: ANSWER_KEY,
      role: "assistant",
      text: "The text of the page",
    });
    expect(shownMessages([STORED_QUESTION, STORED_ANSWER], whole)).toEqual([
      { key: QUESTION_KEY, role: "user", text: QUESTION.text },
      { key: ANSWER_KEY, role: "assistant", text: STORED_ANSWER.text },
    ]);
  });

  it("put the exchanges of the page after the earlier history, in the order they were asked", () => {
    const earlier: ChatMessage = {
      id: "11111111-1111-4111-8111-111111111111",
      role: "user",
      text: "An earlier question",
      createdAt: "2025-08-14T03:00:00.000Z",
    };
    const exchanges = after(
      ASKED,
      A_PART,
      ended("stopped"),
      { type: "asked", question: OTHER_QUESTION, run: 2 },
      { type: "ended", run: 2, end: { state: "done", text: "It was late." } },
    );
    const history: ChatMessage[] = [
      earlier,
      { ...STORED_QUESTION, ...OTHER_QUESTION },
    ];

    expect(shownMessages(history, exchanges).map(({ text }) => text)).toEqual([
      "An earlier question",
      QUESTION.text,
      "It is ",
      OTHER_QUESTION.text,
      "It was late.",
    ]);
  });

  it.each(["stopped", "failed"] as const)(
    "say that the last answer has %s, with the part that came, and let it be asked for again",
    (state) => {
      expect(shownMessages([], after(ASKED, A_PART, ended(state)))[1]).toEqual({
        key: ANSWER_KEY,
        role: "assistant",
        text: "It is ",
        state,
        ...AGAIN,
      });
    },
  );

  it("say that an answer was stopped before any piece of it came", () => {
    expect(shownMessages([], after(ASKED, ended("stopped")))[1]).toEqual({
      key: ANSWER_KEY,
      role: "assistant",
      text: "",
      state: "stopped",
      ...AGAIN,
    });
  });

  it("let a last question of the history that has no answer be asked again, and no earlier one", () => {
    const later: ChatMessage = {
      ...STORED_QUESTION,
      ...OTHER_QUESTION,
      createdAt: "2025-08-14T03:25:00.000Z",
    };

    expect(shownMessages([STORED_QUESTION], [])).toEqual([
      { key: QUESTION_KEY, role: "user", text: QUESTION.text },
      {
        key: ANSWER_KEY,
        role: "assistant",
        text: "",
        state: "unanswered",
        ...AGAIN,
      },
    ]);
    expect(
      shownMessages([STORED_QUESTION, later], []).map(({ state, retry }) => [
        state,
        retry?.id,
      ]),
    ).toEqual([
      [undefined, undefined],
      [undefined, undefined],
      ["unanswered", OTHER_QUESTION.id],
    ]);
  });

  it("let only the last question be asked again, and none while an answer is running", () => {
    const twoStopped = after(
      ASKED,
      ended("stopped"),
      { type: "asked", question: OTHER_QUESTION, run: 2 },
      ended("failed", 2),
    );
    const running = after(ASKED, ended("stopped"), {
      type: "asked",
      question: OTHER_QUESTION,
      run: 2,
    });

    expect(
      shownMessages([], twoStopped).map(({ state, retry }) => [
        state,
        retry?.id,
      ]),
    ).toEqual([
      [undefined, undefined],
      ["stopped", undefined],
      [undefined, undefined],
      ["failed", OTHER_QUESTION.id],
    ]);
    expect(
      shownMessages([], running).some(({ retry }) => retry !== undefined),
    ).toBe(false);
  });
});
