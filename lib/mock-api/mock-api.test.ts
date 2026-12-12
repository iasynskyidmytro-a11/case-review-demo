// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatMessage, DecisionInput } from "@/lib/api/client";
import {
  CHAT_ANSWERS,
  CHAT_JOKES,
  DEFAULT_CHAT_ANSWER,
  DEMO_CASE,
  NO_MORE_JOKES,
  promptsIn,
  REVIEW_POINTS,
  speakersIn,
} from "@/lib/demo-data/fixtures";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";
import {
  eventsOf,
  OTHER_QUESTION_ID,
  openMock,
  outcomeOf,
  QUESTION_ID,
  settled,
} from "@/lib/mock-api/test-kit";

const START = new Date("2025-08-14T03:20:00.000Z");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});

afterEach(() => {
  vi.useRealTimers();
});

type Opened = ReturnType<typeof openMock>;

async function decisionOf({ api }: Opened, pointId: string) {
  const list = await settled(api.listReviewPoints("demo"));
  if (list.status !== 200) throw new Error("The list was expected.");
  return list.data.find((point) => point.id === pointId)?.decision;
}

async function historyOf({ api }: Opened): Promise<ChatMessage[]> {
  const history = await settled(api.listChatMessages("demo"));
  if (history.status !== 200) throw new Error("The history was expected.");
  return history.data;
}

async function ask(
  { api }: Opened,
  text = "Why is the motor vehicle figure flagged?",
  id = QUESTION_ID,
) {
  const sent = await settled(api.sendChatMessage("demo", { id, text }));
  if (sent.status !== 200) throw new Error("A stream was expected.");
  return eventsOf(sent.stream);
}

describe("the case and its review points", () => {
  it("are the starting set of the demo, every point open", async () => {
    const { api } = openMock();

    const found = await settled(api.getCase("demo"));
    const list = await settled(api.listReviewPoints("demo"));

    expect(found.status).toBe(200);
    expect(found.data).toEqual(DEMO_CASE);
    expect(list.status).toBe(200);
    expect(list.data).toEqual(
      REVIEW_POINTS.map((point) => ({ ...point, decision: null })),
    );
  });

  it("are not found under another case id", async () => {
    const { api } = openMock();

    const found = await settled(api.getCase("other"));
    const list = await settled(api.listReviewPoints("other"));

    expect(found.status).toBe(404);
    expect(found.data).toMatchObject({ code: "case-not-found" });
    expect(list.status).toBe(404);
  });

  it("refuse an id that is longer than the contract allows", async () => {
    const { api } = openMock();

    const found = await settled(api.getCase("a".repeat(65)));

    expect(found.status).toBe(400);
    expect(found.data).toMatchObject({ code: "invalid-request" });
  });
});

describe("a decision", () => {
  it("is stored with its time and given back with the point", async () => {
    const opened = openMock();

    const accepted = await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    const rejected = await settled(
      opened.api.putReviewPointDecision("demo", "rp-2", {
        outcome: "rejected",
        note: "Receipt requested.",
      }),
    );

    expect(accepted.status).toBe(200);
    expect(accepted.data).toEqual({
      ...REVIEW_POINTS[0],
      decision: {
        outcome: "accepted",
        decidedAt: new Date(
          START.getTime() + MOCK_TIMING.answerMs,
        ).toISOString(),
      },
    });
    expect(rejected.data).toMatchObject({
      id: "rp-2",
      decision: { outcome: "rejected", note: "Receipt requested." },
    });
    expect(await decisionOf(opened, "rp-1")).toMatchObject({
      outcome: "accepted",
    });
    expect(await decisionOf(opened, "rp-3")).toBeNull();
  });

  it("sent again changes nothing, its time included", async () => {
    const opened = openMock();
    const input: DecisionInput = { outcome: "rejected", note: "Why?" };
    const first = await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", input),
    );
    vi.setSystemTime(START.getTime() + 60_000);

    const again = await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", input),
    );

    expect(again.status).toBe(200);
    expect(again.data).toEqual(first.data);
  });

  it("is replaced by a different one, with a new time", async () => {
    const opened = openMock();
    const first = await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "rejected",
        note: "Why?",
      }),
    );
    vi.setSystemTime(START.getTime() + 60_000);

    await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );

    const stored = await decisionOf(opened, "rp-1");
    expect(stored?.outcome).toBe("accepted");
    expect(stored).not.toHaveProperty("note");
    expect(stored?.decidedAt).not.toBe(
      first.status === 200 ? first.data.decision?.decidedAt : undefined,
    );
  });

  it("is refused when it does not follow the contract", async () => {
    const opened = openMock();

    const noted = await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
        note: "A note with an accepted decision.",
      }),
    );
    const unknown = await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "postponed",
      } as unknown as DecisionInput),
    );

    expect(noted.status).toBe(400);
    expect(noted.data).toMatchObject({
      code: "invalid-request",
      detail: "A note is allowed only with a rejected decision.",
    });
    expect(unknown.status).toBe(400);
    expect(await decisionOf(opened, "rp-1")).toBeNull();
  });

  it("is not stored for a review point that does not exist", async () => {
    const { api } = openMock();

    const saved = await settled(
      api.putReviewPointDecision("demo", "rp-99", { outcome: "accepted" }),
    );
    const undone = await settled(
      api.deleteReviewPointDecision("demo", "rp-99"),
    );

    expect(saved.status).toBe(404);
    expect(saved.data).toMatchObject({ code: "review-point-not-found" });
    expect(undone.status).toBe(404);
  });

  it("is removed by undo, and undo of an open point is no error", async () => {
    const opened = openMock();
    await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );

    const undone = await settled(
      opened.api.deleteReviewPointDecision("demo", "rp-1"),
    );
    const again = await settled(
      opened.api.deleteReviewPointDecision("demo", "rp-1"),
    );

    expect(undone.status).toBe(204);
    expect(again.status).toBe(204);
    expect(await decisionOf(opened, "rp-1")).toBeNull();
  });
});

describe("the demo controls", () => {
  it("make the next save fail once, and nothing is stored by it", async () => {
    const opened = openMock();
    opened.mock.failNextSave();

    const failed = await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    const afterFailure = await decisionOf(opened, "rp-1");
    const retried = await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );

    expect(failed.status).toBe(500);
    expect(failed.data).toMatchObject({ code: "server-error" });
    expect(afterFailure).toBeNull();
    expect(retried.status).toBe(200);
  });

  it("make an undo fail as well, and the decision stays", async () => {
    const opened = openMock();
    await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    opened.mock.failNextSave();

    const failed = await settled(
      opened.api.deleteReviewPointDecision("demo", "rp-1"),
    );

    expect(failed.status).toBe(500);
    expect(await decisionOf(opened, "rp-1")).toMatchObject({
      outcome: "accepted",
    });
  });

  it("keep the failure for a real save: a request that is refused or only reads does not use it up", async () => {
    const opened = openMock();
    opened.mock.failNextSave();

    await settled(
      opened.api.putReviewPointDecision("demo", "rp-99", {
        outcome: "accepted",
      }),
    );
    await settled(opened.api.listReviewPoints("demo"));
    const events = await ask(opened);
    const saved = await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );

    expect(events.at(-1)?.type).toBe("done");
    expect(saved.status).toBe(500);
  });

  it("make every request slow", async () => {
    const { api, mock } = openMock();
    mock.setSlow(true);

    const pending = outcomeOf(api.getCase("demo"));
    let answered = false;
    void pending.then(() => {
      answered = true;
    });
    await vi.advanceTimersByTimeAsync(MOCK_TIMING.slowAnswerMs - 1);
    const before = answered;
    await vi.advanceTimersByTimeAsync(1);

    expect(before).toBe(false);
    expect(answered).toBe(true);
  });

  it("tell the state of their three switches, say every turn of one once, and take a failure back", async () => {
    const { api, mock } = openMock();
    const told: string[] = [];
    const say = () => {
      const { slow, failsNextSave, failsNextAnswer } = mock.switches();
      told.push(
        [
          slow ? "slow" : "usual",
          failsNextSave ? "fails a save" : "saves",
          failsNextAnswer ? "fails an answer" : "answers",
        ].join(", "),
      );
    };
    const stop = mock.onSwitch(say);
    const atTheStart = mock.switches();

    mock.setSlow(true);
    mock.setSlow(true);
    mock.failNextSave();
    mock.failNextSave(false);
    mock.failNextAnswer();
    mock.failNextAnswer();
    mock.failNextAnswer(false);
    mock.setSlow(false);
    const save = await settled(
      api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
    );
    stop();
    mock.setSlow(true);

    expect(atTheStart).toEqual({
      slow: false,
      failsNextSave: false,
      failsNextAnswer: false,
    });
    expect(told).toEqual([
      "slow, saves, answers",
      "slow, fails a save, answers",
      "slow, saves, answers",
      "slow, saves, fails an answer",
      "slow, saves, answers",
      "usual, saves, answers",
    ]);
    expect(save.status).toBe(200);
    expect(mock.switches()).toEqual({
      slow: true,
      failsNextSave: false,
      failsNextAnswer: false,
    });
  });

  it("turn the failure off by themselves when it has happened, and say so", async () => {
    const { api, mock } = openMock();
    const told: boolean[] = [];
    mock.onSwitch(() => told.push(mock.switches().failsNextSave));
    mock.failNextSave();
    const waiting = mock.switches();

    const failed = await settled(
      api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
    );

    expect(waiting).toEqual({
      slow: false,
      failsNextSave: true,
      failsNextAnswer: false,
    });
    expect(failed.status).toBe(500);
    expect(told).toEqual([true, false]);
    expect(mock.switches()).not.toBe(waiting);
    expect(mock.switches().failsNextSave).toBe(false);
  });

  it("keep their switches through a reset", async () => {
    const { api, mock } = openMock();
    mock.setSlow(true);
    mock.failNextSave();
    mock.failNextAnswer();

    await settled(api.resetDemo());

    expect(mock.switches()).toEqual({
      slow: true,
      failsNextSave: true,
      failsNextAnswer: true,
    });
  });

  it("turn the failure of the next answer off by themselves when that answer starts, say so, and fail one answer only", async () => {
    const opened = openMock();
    const told: boolean[] = [];
    opened.mock.onSwitch(() =>
      told.push(opened.mock.switches().failsNextAnswer),
    );
    opened.mock.failNextAnswer();
    const waiting = opened.mock.switches();

    const failed = await ask(opened);
    const next = await ask(
      opened,
      "And the superannuation?",
      OTHER_QUESTION_ID,
    );

    expect(waiting).toEqual({
      slow: false,
      failsNextSave: false,
      failsNextAnswer: true,
    });
    expect(failed.map((event) => event.type)).toEqual(["delta", "error"]);
    expect(told).toEqual([true, false]);
    expect(next.at(-1)?.type).toBe("done");
  });

  it("keep the two failures apart: a save does not use up the failure of an answer, nor an answer the failure of a save", async () => {
    const opened = openMock();
    opened.mock.failNextSave();
    opened.mock.failNextAnswer();

    const save = await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    const afterTheSave = opened.mock.switches();
    opened.mock.failNextSave();
    const events = await ask(opened);

    expect(save.status).toBe(500);
    expect(afterTheSave).toEqual({
      slow: false,
      failsNextSave: false,
      failsNextAnswer: true,
    });
    expect(events.at(-1)?.type).toBe("error");
    expect(opened.mock.switches()).toEqual({
      slow: false,
      failsNextSave: true,
      failsNextAnswer: false,
    });
  });

  it("slow down the pieces of an answer as well", async () => {
    const { api, mock } = openMock();
    mock.setSlow(true);
    const pending = api.sendChatMessage("demo", {
      id: QUESTION_ID,
      text: "Why is the motor vehicle figure flagged?",
    });
    await vi.advanceTimersByTimeAsync(MOCK_TIMING.slowAnswerMs);
    const sent = await pending;
    if (sent.status !== 200) throw new Error("A stream was expected.");
    let pieces = 0;
    const read = (async () => {
      for await (const event of sent.stream) {
        if (event.type === "delta") pieces += 1;
      }
    })();

    await vi.advanceTimersByTimeAsync(MOCK_TIMING.slowPieceMs - 1);
    const beforeItsTime = pieces;
    await vi.advanceTimersByTimeAsync(1);
    const atItsTime = pieces;
    await vi.advanceTimersByTimeAsync(MOCK_TIMING.pieceMs);
    const afterTheUsualTime = pieces;
    await settled(read);

    expect({ beforeItsTime, atItsTime, afterTheUsualTime }).toEqual({
      beforeItsTime: 0,
      atItsTime: 1,
      afterTheUsualTime: 1,
    });
  });
});

describe("the chat", () => {
  it("has no messages at the start", async () => {
    expect(await historyOf(openMock())).toEqual([]);
  });

  it("answers a message as deltas that end with done, and keeps both", async () => {
    const opened = openMock();

    const events = await ask(opened);

    const types = events.map((event) => event.type);
    const last = events.at(-1);
    if (last?.type !== "done") throw new Error("The last event must be done.");
    const text = events
      .map((event) => (event.type === "delta" ? event.text : ""))
      .join("");
    expect(types.length).toBeGreaterThan(2);
    expect(new Set(types.slice(0, -1))).toEqual(new Set(["delta"]));
    expect(text).toContain("48% more");
    expect(last.message).toMatchObject({
      role: "assistant",
      text,
      inReplyTo: QUESTION_ID,
    });
    expect(await historyOf(opened)).toEqual([
      {
        id: QUESTION_ID,
        role: "user",
        text: "Why is the motor vehicle figure flagged?",
        createdAt: new Date(
          START.getTime() + MOCK_TIMING.answerMs,
        ).toISOString(),
      },
      last.message,
    ]);
  });

  it("has an answer for a question about nothing it knows", async () => {
    const events = await ask(openMock(), "What is the weather like?");

    const last = events.at(-1);
    expect(last?.type === "done" && last.message.text).toBe(
      DEFAULT_CHAT_ANSWER,
    );
  });

  it("refuses a message that does not follow the contract", async () => {
    const opened = openMock();

    const empty = await settled(
      opened.api.sendChatMessage("demo", { id: QUESTION_ID, text: "" }),
    );
    const noUuid = await settled(
      opened.api.sendChatMessage("demo", { id: "question-1", text: "Why?" }),
    );

    expect(empty.status).toBe(400);
    expect(noUuid.status).toBe(400);
    expect(await historyOf(opened)).toEqual([]);
  });

  it("takes one id in capital and in small letters for one message", async () => {
    const opened = openMock();
    const events = await ask(opened, "Why?", QUESTION_ID.toUpperCase());

    const again = await settled(
      opened.api.sendChatMessage("demo", { id: QUESTION_ID, text: "Again?" }),
    );

    const history = await historyOf(opened);
    expect(again).toMatchObject({
      status: 409,
      data: { code: "message-exists" },
    });
    expect(events.at(-1)).toMatchObject({
      message: { inReplyTo: QUESTION_ID },
    });
    expect(history.map((message) => message.role)).toEqual([
      "user",
      "assistant",
    ]);
    expect(history[0]?.id).toBe(QUESTION_ID);
  });

  it("finds the message for a retry whatever the case of its id", async () => {
    const opened = openMock();
    opened.mock.failNextAnswer();
    await ask(opened);

    const retry = await settled(
      opened.api.requestChatAnswer("demo", QUESTION_ID.toUpperCase()),
    );
    if (retry.status !== 200) throw new Error("A stream was expected.");
    const events = await eventsOf(retry.stream);
    const again = await settled(
      opened.api.requestChatAnswer("demo", QUESTION_ID.toUpperCase()),
    );

    expect(events.at(-1)).toMatchObject({
      type: "done",
      message: { inReplyTo: QUESTION_ID },
    });
    expect(again).toMatchObject({
      status: 409,
      data: { code: "answer-exists" },
    });
    expect(await historyOf(opened)).toHaveLength(2);
  });

  it("does not store a message twice", async () => {
    const opened = openMock();
    await ask(opened);

    const again = await settled(
      opened.api.sendChatMessage("demo", { id: QUESTION_ID, text: "Again?" }),
    );

    expect(again).toMatchObject({
      status: 409,
      data: { code: "message-exists" },
    });
    expect(await historyOf(opened)).toHaveLength(2);
  });

  it("answers again only a message of the user that has no answer yet", async () => {
    const opened = openMock();
    const events = await ask(opened);
    const answer = events.at(-1);
    if (answer?.type !== "done") throw new Error("An answer was expected.");

    const answered = await settled(
      opened.api.requestChatAnswer("demo", QUESTION_ID),
    );
    const unknown = await settled(
      opened.api.requestChatAnswer("demo", OTHER_QUESTION_ID),
    );
    const anAnswer = await settled(
      opened.api.requestChatAnswer("demo", answer.message.id),
    );
    const noUuid = await settled(
      opened.api.requestChatAnswer("demo", "question-1"),
    );

    expect(answered).toMatchObject({
      status: 409,
      data: { code: "answer-exists" },
    });
    expect(unknown).toMatchObject({
      status: 404,
      data: { code: "message-not-found" },
    });
    expect(anAnswer.status).toBe(404);
    expect(noUuid.status).toBe(400);
    expect(await historyOf(opened)).toHaveLength(2);
  });

  it("ends an answer with an error event when it is told to, stores no answer, and answers on a retry", async () => {
    const opened = openMock();
    opened.mock.failNextAnswer();

    const failed = await ask(opened);
    const afterFailure = await historyOf(opened);
    const retry = await settled(
      opened.api.requestChatAnswer("demo", QUESTION_ID),
    );
    if (retry.status !== 200) throw new Error("A stream was expected.");
    const retried = await eventsOf(retry.stream);

    expect(failed.map((event) => event.type)).toEqual(["delta", "error"]);
    expect(failed.at(-1)).toMatchObject({
      problem: { code: "answer-failed", status: 500 },
    });
    expect(afterFailure.map((message) => message.role)).toEqual(["user"]);
    expect(retried.at(-1)?.type).toBe("done");
    expect((await historyOf(opened)).map((message) => message.role)).toEqual([
      "user",
      "assistant",
    ]);
  });

  it("does not let a failed answer touch the saves, or a failed save the answers", async () => {
    const opened = openMock();
    opened.mock.failNextAnswer();

    const saved = await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    const events = await ask(opened);

    expect(saved.status).toBe(200);
    expect(events.at(-1)?.type).toBe("error");
  });
});

describe("the jokes", () => {
  async function answerTo(opened: Opened, question: string) {
    const last = (await ask(opened, question, crypto.randomUUID())).at(-1);
    return last?.type === "done" ? last.message.text : last?.type;
  }

  async function rolesOf(opened: Opened) {
    return (await historyOf(opened)).map(({ role }) => role);
  }

  it("are told one after another, also when they are asked for in other words and letters, and then the mock says that it has no more", async () => {
    const opened = openMock();
    const answers: unknown[] = [];

    for (const question of [
      "joke",
      "Tell me a JOKE",
      "Another Joke, please",
      "joke",
      "One more joke?",
    ]) {
      answers.push(await answerTo(opened, question));
    }

    expect(answers).toEqual([...CHAT_JOKES, NO_MORE_JOKES, NO_MORE_JOKES]);
  });

  it("leave the answers about the review points and the answer to anything else as they were", async () => {
    const opened = openMock();

    const first = await answerTo(opened, "joke");
    const topic = await answerTo(opened, "And the superannuation?");
    const other = await answerTo(opened, "What is the weather like?");
    const second = await answerTo(opened, "joke");

    expect([first, second]).toEqual(CHAT_JOKES.slice(0, 2));
    expect(topic).toBe(CHAT_ANSWERS[1].text);
    expect(other).toBe(DEFAULT_CHAT_ANSWER);
  });

  it("are not used up by an answer that has failed or was stopped: asking again tells the same one, and the question is stored once", async () => {
    const opened = openMock();
    const again = async (id: string) => {
      const retry = await settled(opened.api.requestChatAnswer("demo", id));
      if (retry.status !== 200) throw new Error("A stream was expected.");
      const last = (await eventsOf(retry.stream)).at(-1);
      return last?.type === "done" ? last.message.text : last?.type;
    };

    opened.mock.failNextAnswer();
    const failed = await answerTo(opened, "joke");
    const afterTheFailure = await again(
      (await historyOf(opened)).at(-1)?.id ?? "",
    );
    const stop = new AbortController();
    const stopped = opened.api.sendChatMessage(
      "demo",
      { id: OTHER_QUESTION_ID, text: "joke" },
      { signal: stop.signal },
    );
    await vi.advanceTimersByTimeAsync(
      MOCK_TIMING.answerMs + MOCK_TIMING.pieceMs,
    );
    await stopped;
    stop.abort();
    await vi.runAllTimersAsync();
    const afterTheStop = await again(OTHER_QUESTION_ID);

    expect(failed).toBe("error");
    expect([afterTheFailure, afterTheStop]).toEqual(CHAT_JOKES.slice(0, 2));
    expect(await rolesOf(opened)).toEqual([
      "user",
      "assistant",
      "user",
      "assistant",
    ]);
  });

  it("go on after a reload, and start with the first one again after a reset", async () => {
    const first = await answerTo(openMock(), "joke");
    const reloaded = openMock();

    const second = await answerTo(reloaded, "joke");
    await settled(reloaded.api.resetDemo());
    const afterTheReset = await answerTo(reloaded, "joke");

    expect([first, second]).toEqual(CHAT_JOKES.slice(0, 2));
    expect(afterTheReset).toBe(CHAT_JOKES[0]);
  });

  it("are dialogues: each names its speakers, also for a part of it, and has an empty line after its first line", () => {
    const speakers = CHAT_JOKES.map((joke) => speakersIn(joke));

    expect(speakers).toEqual([
      ["Gentleman", "Butler"],
      ["Woman", "Zorro", "Horse"],
      ["Doctor", "Trainee"],
    ]);
    expect(CHAT_JOKES.map((joke) => speakersIn(joke.slice(0, 90)))).toEqual(
      speakers,
    );
    expect(
      ["", DEFAULT_CHAT_ANSWER, NO_MORE_JOKES].map(
        (text) => speakersIn(text).length,
      ),
    ).toEqual([0, 0, 0]);
    expect(
      CHAT_JOKES.every((joke) =>
        speakersIn(joke).every((name) => joke.includes(`\n${name}: "`)),
      ),
    ).toBe(true);
    expect(CHAT_JOKES.map((joke) => joke.split("\n")[1])).toEqual(["", "", ""]);
  });

  it("stand beside two answers that name phrases to pick, each of which is in its answer and has an answer of its own", async () => {
    const opened = openMock();
    const [joke, motor, loan] = promptsIn(DEFAULT_CHAT_ANSWER);

    expect(promptsIn(DEFAULT_CHAT_ANSWER)).toEqual([
      "joke",
      "motor vehicle expenses",
      "the loan to a director",
    ]);
    expect(promptsIn(NO_MORE_JOKES)).toEqual([motor, loan]);
    expect(
      [DEFAULT_CHAT_ANSWER, NO_MORE_JOKES].every((answer) =>
        promptsIn(answer).every((phrase) => answer.includes(phrase)),
      ),
    ).toBe(true);
    expect(
      [CHAT_JOKES[0], CHAT_ANSWERS[0].text, "joke"].map(
        (text) => promptsIn(text).length,
      ),
    ).toEqual([0, 0, 0]);
    expect(await answerTo(opened, joke)).toBe(CHAT_JOKES[0]);
    expect(await answerTo(opened, motor)).toBe(CHAT_ANSWERS[0].text);
    expect(await answerTo(opened, loan)).toBe(CHAT_ANSWERS[4].text);
  });
});

describe("a reset", () => {
  it("removes every decision and empties the chat", async () => {
    const opened = openMock();
    await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    await ask(opened);

    const reset = await settled(opened.api.resetDemo());

    expect(reset.status).toBe(204);
    expect(await decisionOf(opened, "rp-1")).toBeNull();
    expect(await historyOf(opened)).toEqual([]);
  });
});

describe("a reload of the page", () => {
  it("keeps the decisions and the finished chat, with a new mock over the same storage", async () => {
    const before = openMock();
    await settled(
      before.api.putReviewPointDecision("demo", "rp-2", {
        outcome: "rejected",
        note: "Receipt requested.",
      }),
    );
    await ask(before);

    const after = openMock();

    expect(await decisionOf(after, "rp-2")).toMatchObject({
      outcome: "rejected",
      note: "Receipt requested.",
    });
    expect((await historyOf(after)).map((message) => message.role)).toEqual([
      "user",
      "assistant",
    ]);
  });

  it("in the middle of an answer keeps the message of the user, and the answer can be asked for again", async () => {
    const before = openMock();
    void before.api.sendChatMessage("demo", { id: QUESTION_ID, text: "Why?" });
    await vi.advanceTimersByTimeAsync(
      MOCK_TIMING.answerMs + MOCK_TIMING.pieceMs,
    );
    vi.clearAllTimers();

    const after = openMock();
    const history = await historyOf(after);
    const retry = await settled(
      after.api.requestChatAnswer("demo", QUESTION_ID),
    );

    expect(history.map((message) => message.role)).toEqual(["user"]);
    expect(retry.status).toBe(200);
  });

  it("starts from the starting set when the stored data cannot be read", async () => {
    const before = openMock();
    await settled(
      before.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    sessionStorage.setItem(sessionStorage.key(0) ?? "", "{ not json");

    const after = openMock();

    expect(await decisionOf(after, "rp-1")).toBeNull();
    const saved = await settled(
      after.api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
    );
    expect(saved.status).toBe(200);
  });

  it("starts from the starting set in a new session", async () => {
    const before = openMock("session-one");
    await settled(
      before.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    await ask(before);

    const after = openMock("session-two");

    expect(await decisionOf(after, "rp-1")).toBeNull();
    expect(await historyOf(after)).toEqual([]);
  });
});

describe("a request outside the contract", () => {
  it("gets no answer at all", async () => {
    const { mock } = openMock();

    const thrown = await outcomeOf(
      mock.transport(new Request("http://localhost:3000/v1/cases")),
    );
    const outside = await outcomeOf(
      mock.transport(new Request("http://localhost:3000/v2/cases/demo")),
    );

    expect(thrown).toBeInstanceOf(TypeError);
    expect(outside).toBeInstanceOf(TypeError);
  });

  it("gets no answer when the browser refuses to store the change, and nothing is half stored", async () => {
    const opened = openMock();
    await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    const refusal = new DOMException(
      "The storage is full.",
      "QuotaExceededError",
    );
    const blocked = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw refusal;
      });

    const save = await outcomeOf(
      settled(
        opened.api.putReviewPointDecision("demo", "rp-2", {
          outcome: "accepted",
        }),
      ),
    );
    const message = await outcomeOf(
      settled(
        opened.api.sendChatMessage("demo", { id: QUESTION_ID, text: "Why?" }),
      ),
    );
    blocked.mockRestore();

    expect(save).toBe(refusal);
    expect(message).toBe(refusal);
    expect(await decisionOf(opened, "rp-2")).toBeNull();
    expect(await historyOf(opened)).toEqual([]);
    expect((await ask(opened)).at(-1)?.type).toBe("done");
  });
});
