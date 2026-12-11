// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatStreamEvent } from "@/lib/api/client";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";
import {
  BASE_URL,
  eventsOf,
  OTHER_QUESTION_ID,
  openMock,
  outcomeOf,
  QUESTION_ID,
  settled,
} from "@/lib/mock-api/test-kit";

const { answerMs, pieceMs, slowAnswerMs } = MOCK_TIMING;
const ABORTED = { name: "AbortError" };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2025-08-14T03:20:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

type Opened = ReturnType<typeof openMock>;

async function decisions({ api }: Opened) {
  const list = await settled(api.listReviewPoints("demo"));
  if (list.status !== 200) throw new Error("The list was expected.");
  return Object.fromEntries(
    list.data.map((point) => [point.id, point.decision?.outcome ?? null]),
  );
}

async function roles({ api }: Opened) {
  const history = await settled(api.listChatMessages("demo"));
  if (history.status !== 200) throw new Error("The history was expected.");
  return history.data.map((message) => message.role);
}

async function streaming(
  { api }: Opened,
  signal?: AbortSignal,
  id = QUESTION_ID,
) {
  const pending = api.sendChatMessage(
    "demo",
    { id, text: "Why is the motor vehicle figure flagged?" },
    { signal },
  );
  await vi.advanceTimersByTimeAsync(answerMs + pieceMs);
  const sent = await pending;
  if (sent.status !== 200) throw new Error("A stream was expected.");
  const reader = sent.stream[Symbol.asyncIterator]();
  const first = await reader.next();
  return { reader, first: first.value as ChatStreamEvent };
}

async function rest(reader: AsyncIterator<ChatStreamEvent>) {
  const reading = outcomeOf(
    (async () => {
      const events: ChatStreamEvent[] = [];
      for (;;) {
        const next = await reader.next();
        if (next.done === true) return events;
        events.push(next.value);
      }
    })(),
  );
  await vi.runAllTimersAsync();
  return reading;
}

describe("two changes at once", () => {
  it("on different points are both kept", async () => {
    const opened = openMock();
    opened.mock.setSlow(true);

    const first = opened.api.putReviewPointDecision("demo", "rp-1", {
      outcome: "accepted",
    });
    await vi.advanceTimersByTimeAsync(slowAnswerMs / 2);
    const second = opened.api.putReviewPointDecision("demo", "rp-2", {
      outcome: "rejected",
    });
    const undone = opened.api.deleteReviewPointDecision("demo", "rp-3");
    await vi.runAllTimersAsync();

    expect((await first).status).toBe(200);
    expect((await second).status).toBe(200);
    expect((await undone).status).toBe(204);
    expect(await decisions(opened)).toMatchObject({
      "rp-1": "accepted",
      "rp-2": "rejected",
      "rp-3": null,
    });
  });

  it("on one point end with the one that came last", async () => {
    const opened = openMock();
    opened.mock.setSlow(true);

    const first = opened.api.putReviewPointDecision("demo", "rp-1", {
      outcome: "accepted",
    });
    await vi.advanceTimersByTimeAsync(1);
    const second = opened.api.putReviewPointDecision("demo", "rp-1", {
      outcome: "rejected",
    });
    await vi.runAllTimersAsync();

    expect((await first).status).toBe(200);
    expect((await second).data).toMatchObject({
      decision: { outcome: "rejected" },
    });
    expect(await decisions(opened)).toMatchObject({ "rp-1": "rejected" });
  });

  it("with an undo that comes after a save leave the point open", async () => {
    const opened = openMock();
    await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );

    const saved = opened.api.putReviewPointDecision("demo", "rp-1", {
      outcome: "rejected",
    });
    await vi.advanceTimersByTimeAsync(1);
    const undone = opened.api.deleteReviewPointDecision("demo", "rp-1");
    await vi.runAllTimersAsync();

    expect((await saved).status).toBe(200);
    expect((await undone).status).toBe(204);
    expect(await decisions(opened)).toMatchObject({ "rp-1": null });
  });
});

describe("a request that is cancelled", () => {
  it("before its answer changes nothing and leaves no timer", async () => {
    const opened = openMock();
    const controller = new AbortController();

    const pending = outcomeOf(
      opened.api.putReviewPointDecision(
        "demo",
        "rp-1",
        { outcome: "accepted" },
        { signal: controller.signal },
      ),
    );
    await vi.advanceTimersByTimeAsync(answerMs - 1);
    controller.abort();

    expect(await pending).toMatchObject(ABORTED);
    expect(vi.getTimerCount()).toBe(0);
    expect(await decisions(opened)).toMatchObject({ "rp-1": null });
  });

  it("before it is sent does not reach the data, a reset included", async () => {
    const opened = openMock();
    await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    const controller = new AbortController();
    controller.abort();

    const reset = await outcomeOf(
      opened.api.resetDemo({ signal: controller.signal }),
    );

    expect(reset).toMatchObject(ABORTED);
    expect(await decisions(opened)).toMatchObject({ "rp-1": "accepted" });
  });

  it("while its body is read puts no listener on a signal that is already cancelled", async () => {
    const { mock } = openMock();
    const controller = new AbortController();
    const request = new Request(
      `${BASE_URL}/cases/demo/review-points/rp-1/decision`,
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ outcome: "accepted" }),
        signal: controller.signal,
      },
    );
    const added = vi.spyOn(AbortSignal.prototype, "addEventListener");

    const pending = outcomeOf(settled(mock.transport(request)));
    controller.abort();
    const before = added.mock.calls.length;

    expect(await pending).toMatchObject(ABORTED);
    expect(
      added.mock.calls.slice(before).filter(([type]) => type === "abort"),
    ).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("takes its listener off the signal of the request, however it ends", async () => {
    const { mock } = openMock();
    const controller = new AbortController();
    const watched = (path: string) => {
      const request = new Request(`${BASE_URL}${path}`, {
        signal: controller.signal,
      });
      const added = vi.spyOn(request.signal, "addEventListener");
      const removed = vi.spyOn(request.signal, "removeEventListener");
      return { request, added, removed };
    };

    const answered = watched("/cases/demo");
    await settled(mock.transport(answered.request));
    const cancelled = watched("/cases/demo/review-points");
    const pending = outcomeOf(mock.transport(cancelled.request));
    controller.abort();
    await pending;

    for (const { added, removed } of [answered, cancelled]) {
      expect(added).toHaveBeenCalledTimes(1);
      expect(removed).toHaveBeenCalledTimes(1);
      expect(removed.mock.calls[0]?.[1]).toBe(added.mock.calls[0]?.[1]);
    }
  });
});

describe("a reset in the middle", () => {
  it("cancels a change that is still running, which then changes nothing", async () => {
    const opened = openMock();
    opened.mock.setSlow(true);

    const saved = outcomeOf(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    await vi.advanceTimersByTimeAsync(slowAnswerMs / 2);
    const reset = opened.api.resetDemo();
    await vi.runAllTimersAsync();

    expect(await saved).toMatchObject(ABORTED);
    expect((await reset).status).toBe(204);
    expect(await decisions(opened)).toMatchObject({ "rp-1": null });
  });

  it("cancels a read that is still running, so no old list arrives after it", async () => {
    const opened = openMock();
    await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    opened.mock.setSlow(true);

    const list = outcomeOf(opened.api.listReviewPoints("demo"));
    await vi.advanceTimersByTimeAsync(slowAnswerMs / 2);
    const reset = opened.api.resetDemo();
    await vi.runAllTimersAsync();

    expect(await list).toMatchObject(ABORTED);
    expect((await reset).status).toBe(204);
  });

  it("works at once, before its own answer comes", async () => {
    const opened = openMock();
    await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    opened.mock.setSlow(true);

    const reset = opened.api.resetDemo();
    await vi.advanceTimersByTimeAsync(1);
    const saved = opened.api.putReviewPointDecision("demo", "rp-2", {
      outcome: "rejected",
    });
    await vi.runAllTimersAsync();

    expect((await reset).status).toBe(204);
    expect((await saved).status).toBe(200);
    expect(await decisions(opened)).toMatchObject({
      "rp-1": null,
      "rp-2": "rejected",
    });
  });

  it("stops an answer that is being streamed, empties the chat and frees the next answer", async () => {
    const opened = openMock();
    const { reader, first } = await streaming(opened);

    const reset = opened.api.resetDemo();
    const cut = await rest(reader);

    expect(first.type).toBe("delta");
    expect(cut).toMatchObject(ABORTED);
    expect((await reset).status).toBe(204);
    expect(vi.getTimerCount()).toBe(0);
    expect(await roles(opened)).toEqual([]);
    const again = await settled(
      opened.api.sendChatMessage("demo", { id: QUESTION_ID, text: "Why?" }),
    );
    expect(again.status).toBe(200);
  });
});

describe("an answer that is being streamed", () => {
  it("is the only one: a second message is refused and not stored", async () => {
    const opened = openMock();
    const { reader } = await streaming(opened);

    const second = opened.api.sendChatMessage("demo", {
      id: OTHER_QUESTION_ID,
      text: "And the superannuation?",
    });
    const retry = opened.api.requestChatAnswer("demo", QUESTION_ID);
    await vi.advanceTimersByTimeAsync(answerMs);

    const busy = { status: 409, data: { code: "answer-in-progress" } };
    expect(await second).toMatchObject(busy);
    expect(await retry).toMatchObject(busy);
    const events = await rest(reader);
    expect((events as ChatStreamEvent[]).at(-1)?.type).toBe("done");
    expect(await roles(opened)).toEqual(["user", "assistant"]);
  });

  it("stops when the client stops it: no answer is stored, no timer is left, and the answer can be asked for again", async () => {
    const opened = openMock();
    const controller = new AbortController();
    const { reader } = await streaming(opened, controller.signal);

    controller.abort();
    const afterStop = await rest(reader);

    expect(afterStop).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    expect(await roles(opened)).toEqual(["user"]);

    const retry = await settled(
      opened.api.requestChatAnswer("demo", QUESTION_ID),
    );
    if (retry.status !== 200) throw new Error("A stream was expected.");
    expect((await eventsOf(retry.stream)).at(-1)?.type).toBe("done");
    expect(await roles(opened)).toEqual(["user", "assistant"]);
  });

  it("stops when the reader lets go of the stream without a signal", async () => {
    const opened = openMock();
    const { reader } = await streaming(opened);

    await reader.return?.();
    await vi.runAllTimersAsync();

    expect(vi.getTimerCount()).toBe(0);
    expect(await roles(opened)).toEqual(["user"]);
    const next = await settled(
      opened.api.sendChatMessage("demo", {
        id: OTHER_QUESTION_ID,
        text: "And the superannuation?",
      }),
    );
    expect(next.status).toBe(200);
  });

  it("goes on when nobody reads it, and the answer is stored", async () => {
    const opened = openMock();

    const sent = await settled(
      opened.api.sendChatMessage("demo", { id: QUESTION_ID, text: "Why?" }),
    );

    expect(sent.status).toBe(200);
    expect(await roles(opened)).toEqual(["user", "assistant"]);
  });
});

describe("one message sent twice at the same moment", () => {
  it("is stored once: the second request is refused", async () => {
    const opened = openMock();
    const message = { id: QUESTION_ID, text: "Why?" };

    const first = opened.api.sendChatMessage("demo", message);
    const second = opened.api.sendChatMessage("demo", message);
    await vi.runAllTimersAsync();

    expect((await first).status).toBe(200);
    expect(await second).toMatchObject({
      status: 409,
      data: { code: "message-exists" },
    });
    expect(await roles(opened)).toEqual(["user", "assistant"]);
  });

  it("is answered once when the answer is asked for twice", async () => {
    const opened = openMock();
    opened.mock.failNextAnswer();
    await settled(
      opened.api.sendChatMessage("demo", { id: QUESTION_ID, text: "Why?" }),
    );

    const first = opened.api.requestChatAnswer("demo", QUESTION_ID);
    const second = opened.api.requestChatAnswer("demo", QUESTION_ID);
    await vi.runAllTimersAsync();

    expect((await first).status).toBe(200);
    expect((await second).status).toBe(409);
    expect(await roles(opened)).toEqual(["user", "assistant"]);
  });
});

describe("a page of an old session that the browser brings back from its cache", () => {
  it("stores nothing over the data of the session that came after it", async () => {
    const old = openMock("session-one");
    old.mock.setSlow(true);
    const waiting = outcomeOf(
      old.api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
    );
    const next = openMock("session-two");
    const saved = next.api.putReviewPointDecision("demo", "rp-2", {
      outcome: "rejected",
    });
    await vi.advanceTimersByTimeAsync(answerMs);
    await saved;
    const kept = sessionStorage.getItem(sessionStorage.key(0) ?? "");

    await vi.runAllTimersAsync();
    old.mock.close();

    expect(await waiting).toMatchObject({ name: "InvalidStateError" });
    expect(sessionStorage.getItem(sessionStorage.key(0) ?? "")).toBe(kept);
    expect(await decisions(next)).toMatchObject({
      "rp-1": null,
      "rp-2": "rejected",
    });
  });

  it("stores nothing either after the new session has ended and removed its data", async () => {
    const old = openMock("session-one");
    const next = openMock("session-two");
    next.mock.close();

    const late = await outcomeOf(
      settled(
        old.api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
      ),
    );
    const message = await outcomeOf(
      settled(
        old.api.sendChatMessage("demo", { id: QUESTION_ID, text: "Why?" }),
      ),
    );
    const reset = await outcomeOf(settled(old.api.resetDemo()));

    expect(late).toMatchObject({ name: "InvalidStateError" });
    expect(message).toMatchObject({ name: "InvalidStateError" });
    expect(reset).toMatchObject({ name: "InvalidStateError" });
    expect(sessionStorage).toHaveLength(0);
  });
});

describe("closing the mock", () => {
  it("cancels what is running, removes the data and refuses every later request", async () => {
    const opened = openMock();
    await settled(
      opened.api.putReviewPointDecision("demo", "rp-1", {
        outcome: "accepted",
      }),
    );
    const { reader } = await streaming(opened);
    const saved = outcomeOf(
      opened.api.putReviewPointDecision("demo", "rp-2", {
        outcome: "accepted",
      }),
    );

    opened.mock.close();
    const cut = await rest(reader);
    const later = await outcomeOf(opened.api.getCase("demo"));
    const lateSave = await outcomeOf(
      opened.api.putReviewPointDecision("demo", "rp-3", {
        outcome: "accepted",
      }),
    );

    expect(await saved).toMatchObject(ABORTED);
    expect(cut).toMatchObject(ABORTED);
    expect(later).toMatchObject(ABORTED);
    expect(lateSave).toMatchObject(ABORTED);
    expect(vi.getTimerCount()).toBe(0);
    expect(sessionStorage).toHaveLength(0);
  });

  it("of an old session leaves the data of the session that came after it", async () => {
    const old = openMock("session-one");
    await settled(
      old.api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
    );
    const next = openMock("session-two");
    await settled(
      next.api.putReviewPointDecision("demo", "rp-2", { outcome: "rejected" }),
    );

    old.mock.close();

    expect(await decisions(next)).toMatchObject({
      "rp-1": null,
      "rp-2": "rejected",
    });
  });
});
