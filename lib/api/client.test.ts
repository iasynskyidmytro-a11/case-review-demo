import { describe, expect, it, vi } from "vitest";
import {
  type ChatStreamEvent,
  createApiClient,
  type Problem,
  type ReviewPoint,
  type Transport,
} from "@/lib/api/client";

const BASE_URL = "https://api.example.test/v1";
const MESSAGE_ID = "3f0c1c5e-8a55-4d0b-9b1e-0d6c1a2f4e10";

const openPoint: ReviewPoint = {
  id: "rp-1",
  title: "Motor vehicle expenses are up 48% on last year",
  finding: "No logbook is on file.",
  figure: { label: "Motor vehicle expenses", amountCents: 1845000 },
  document: { name: "General ledger FY2025.xlsx" },
  suggestion: "Ask the client for the logbook.",
  decision: null,
};

const caseNotFound: Problem = {
  title: "The case was not found",
  status: 404,
  code: "case-not-found",
};

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function problem(body: Problem): Response {
  return new Response(JSON.stringify(body), {
    status: body.status,
    headers: { "content-type": "application/problem+json" },
  });
}

function recording(answer: (request: Request) => Response) {
  const requests: Request[] = [];
  const transport: Transport = (request) => {
    // A copy, because the body of a request can be read only once.
    requests.push(request.clone());
    return Promise.resolve(answer(request));
  };
  return { requests, transport };
}

function frame(event: ChatStreamEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

function eventStream(
  pieces: string[],
  {
    breaks = false,
    onCancel,
  }: { breaks?: boolean; onCancel?: () => void } = {},
): Response {
  const encoder = new TextEncoder();
  let next = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (next < pieces.length) {
        controller.enqueue(encoder.encode(pieces[next]));
        next += 1;
      } else if (breaks) controller.error(new TypeError("connection lost"));
      else controller.close();
    },
    cancel() {
      onCancel?.();
    },
  });
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

function heldStream() {
  const encoder = new TextEncoder();
  let feed: ReadableStreamDefaultController<Uint8Array> | undefined;
  let released = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      feed = controller;
    },
    cancel() {
      released = true;
    },
  });
  return {
    response: new Response(body, {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    }),
    send: (piece: string) => feed?.enqueue(encoder.encode(piece)),
    close: () => feed?.close(),
    isReleased: () => released,
  };
}

const done: ChatStreamEvent = {
  type: "done",
  message: {
    id: "9a7b2d14-55c3-4f6e-8d21-7b3e5c9f0a42",
    role: "assistant",
    text: "It is 48% higher.",
    createdAt: "2025-08-14T03:21:09Z",
    inReplyTo: MESSAGE_ID,
  },
};

describe("a request", () => {
  it("goes through the given transport with the base URL, the method, the path and the body", async () => {
    const { requests, transport } = recording(() => json(openPoint));
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    await api.putReviewPointDecision("demo", "rp-1", {
      outcome: "rejected",
      note: "Receipt requested.",
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]?.method).toBe("PUT");
    expect(requests[0]?.url).toBe(
      `${BASE_URL}/cases/demo/review-points/rp-1/decision`,
    );
    expect(requests[0]?.headers.get("content-type")).toBe("application/json");
    const body: unknown = await requests[0]?.json();
    expect(body).toEqual({ outcome: "rejected", note: "Receipt requested." });
  });

  it("has the method and the path of the spec, for every operation", async () => {
    const { requests, transport } = recording(() => problem(caseNotFound));
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    await api.getCase("demo");
    await api.listReviewPoints("demo");
    await api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" });
    await api.deleteReviewPointDecision("demo", "rp-1");
    await api.listChatMessages("demo");
    await api.sendChatMessage("demo", { id: MESSAGE_ID, text: "Why?" });
    await api.requestChatAnswer("demo", MESSAGE_ID);
    await api.resetDemo();

    expect(
      requests.map(
        ({ method, url }) => `${method} ${url.replace(BASE_URL, "")}`,
      ),
    ).toEqual([
      "GET /cases/demo",
      "GET /cases/demo/review-points",
      "PUT /cases/demo/review-points/rp-1/decision",
      "DELETE /cases/demo/review-points/rp-1/decision",
      "GET /cases/demo/chat/messages",
      "POST /cases/demo/chat/messages",
      `POST /cases/demo/chat/messages/${MESSAGE_ID}/answer`,
      "POST /demo/reset",
    ]);
  });

  it("does not double the slash after a base URL that ends with one", async () => {
    const { requests, transport } = recording(() => json(openPoint));
    const api = createApiClient({ baseUrl: `${BASE_URL}/`, transport });

    await api.getCase("demo");

    expect(requests[0]?.url).toBe(`${BASE_URL}/cases/demo`);
  });

  it("goes to the network when no transport is given", async () => {
    const network = vi.fn<Transport>(() => Promise.resolve(json(openPoint)));
    vi.stubGlobal("fetch", network);
    const api = createApiClient({ baseUrl: BASE_URL });

    await api.getCase("demo");

    expect(network).toHaveBeenCalledOnce();
    expect(network.mock.calls[0]?.[0].url).toBe(`${BASE_URL}/cases/demo`);
  });
});

describe("an id in a path", () => {
  it.each(["demo", "rp-1", "A1-b2", MESSAGE_ID])(
    "is sent as it is when the spec allows it: %j",
    async (id) => {
      const { requests, transport } = recording(() => json(openPoint));
      const api = createApiClient({ baseUrl: BASE_URL, transport });

      await api.getCase(id);
      await api.putReviewPointDecision("demo", id, { outcome: "accepted" });
      await api.requestChatAnswer("demo", id);

      expect(requests.map(({ url }) => url.replace(BASE_URL, ""))).toEqual([
        `/cases/${id}`,
        `/cases/demo/review-points/${id}/decision`,
        `/cases/demo/chat/messages/${id}/answer`,
      ]);
    },
  );

  it.each([
    "",
    ".",
    "..",
    "demo/chat/messages",
    "demo/../other",
    "..%2Fother",
    "demo?reset=1",
    "demo#top",
    "demo\\other",
    "two words",
    "café",
    "under_score",
  ])(
    "is refused before anything is sent when the spec does not allow it: %j",
    async (id) => {
      const { requests, transport } = recording(() => json(openPoint));
      const api = createApiClient({ baseUrl: BASE_URL, transport });

      await expect(api.getCase(id)).rejects.toBeInstanceOf(RangeError);
      await expect(
        api.putReviewPointDecision("demo", id, { outcome: "accepted" }),
      ).rejects.toBeInstanceOf(RangeError);
      await expect(api.requestChatAnswer("demo", id)).rejects.toBeInstanceOf(
        RangeError,
      );
      await expect(
        api.sendChatMessage(id, { id: MESSAGE_ID, text: "Why?" }),
      ).rejects.toBeInstanceOf(RangeError);

      expect(requests).toHaveLength(0);
    },
  );
});

describe("an answer", () => {
  it("with JSON is given with its status and its data", async () => {
    const { transport } = recording(() => json([openPoint]));
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    const result = await api.listReviewPoints("demo");

    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.data).toEqual([openPoint]);
    expect(result.data[0]?.figure.amountCents).toBe(1845000);
  });

  it("with no body is given with its status alone", async () => {
    const { transport } = recording(() => new Response(null, { status: 204 }));
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    const undone = await api.deleteReviewPointDecision("demo", "rp-1");
    const reset = await api.resetDemo();

    expect(undone.status).toBe(204);
    expect(undone.data).toBeUndefined();
    expect(reset.status).toBe(204);
  });

  it("with an error status is a result that holds the problem, not a throw", async () => {
    const saveFailed: Problem = {
      title: "The change was not saved",
      status: 500,
      code: "server-error",
    };
    const { transport } = recording((request) =>
      problem(request.method === "GET" ? caseNotFound : saveFailed),
    );
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    const missing = await api.getCase("nowhere");
    const failed = await api.putReviewPointDecision("demo", "rp-1", {
      outcome: "accepted",
    });

    expect(missing.status).toBe(404);
    if (missing.status === 404) expect(missing.data).toEqual(caseNotFound);
    expect(missing.headers.get("content-type")).toBe(
      "application/problem+json",
    );
    expect(failed.status).toBe(500);
    if (failed.status === 500) expect(failed.data.code).toBe("server-error");
  });
});

describe("a request that gets no answer", () => {
  it("is thrown as the transport threw it when the connection fails", async () => {
    const failure = new TypeError("fetch failed");
    const api = createApiClient({
      baseUrl: BASE_URL,
      transport: () => Promise.reject(failure),
    });

    await expect(api.getCase("demo")).rejects.toBe(failure);
  });

  it("is thrown as an AbortError when it is cancelled, and the transport gets the signal", async () => {
    const controller = new AbortController();
    const api = createApiClient({
      baseUrl: BASE_URL,
      transport: (request) =>
        new Promise<Response>((_resolve, reject) => {
          request.signal.addEventListener("abort", () => {
            reject(request.signal.reason as Error);
          });
        }),
    });

    const pending = api.getCase("demo", { signal: controller.signal });
    controller.abort();

    const error: unknown = await pending.catch((thrown: unknown) => thrown);
    expect(error).toMatchObject({ name: "AbortError" });
    expect(error).not.toBeInstanceOf(TypeError);
  });
});

describe("the answer stream", () => {
  it("is handed over unread and gives the events of the spec in order", async () => {
    const { requests, transport } = recording(() =>
      eventStream([
        frame({ type: "delta", text: "It is " }),
        // One event that arrives in two pieces.
        'event: delta\ndata: {"type":"delta",',
        '"text":"48% higher."}\n\n',
        frame(done),
      ]),
    );
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    const result = await api.sendChatMessage("demo", {
      id: MESSAGE_ID,
      text: "Why is it flagged?",
    });
    if (result.status !== 200) throw new Error("A stream was expected.");
    const events: ChatStreamEvent[] = [];
    for await (const event of result.stream) events.push(event);

    expect(events.map((event) => event.type)).toEqual([
      "delta",
      "delta",
      "done",
    ]);
    const text = events
      .map((event) => (event.type === "delta" ? event.text : ""))
      .join("");
    expect(text).toBe("It is 48% higher.");
    expect(events.at(-1)).toEqual(done);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.headers.get("accept")).toBe("text/event-stream");
    const sent: unknown = await requests[0]?.json();
    expect(sent).toEqual({ id: MESSAGE_ID, text: "Why is it flagged?" });
  });

  it("ends when the server closes it without done, and the request is not sent again", async () => {
    const { requests, transport } = recording(() =>
      eventStream([frame({ type: "delta", text: "It is " })]),
    );
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    const result = await api.requestChatAnswer("demo", MESSAGE_ID);
    if (result.status !== 200) throw new Error("A stream was expected.");
    const types: string[] = [];
    for await (const event of result.stream) types.push(event.type);

    expect(types).toEqual(["delta"]);
    expect(requests).toHaveLength(1);
  });

  it("throws when the connection breaks, and the request is not sent again", async () => {
    const { requests, transport } = recording(() =>
      eventStream([frame({ type: "delta", text: "It is " })], { breaks: true }),
    );
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    const result = await api.sendChatMessage("demo", {
      id: MESSAGE_ID,
      text: "Why?",
    });
    if (result.status !== 200) throw new Error("A stream was expected.");
    const types: string[] = [];
    const reading = (async () => {
      for await (const event of result.stream) types.push(event.type);
    })();

    await expect(reading).rejects.toThrow("connection lost");
    expect(types).toEqual(["delta"]);
    expect(requests).toHaveLength(1);
  });

  it("stops when the request is cancelled: nothing more arrives and the body is released", async () => {
    const controller = new AbortController();
    let released = false;
    const { transport } = recording(() =>
      eventStream(
        [
          frame({ type: "delta", text: "one " }),
          frame({ type: "delta", text: "two " }),
          frame(done),
        ],
        {
          onCancel: () => {
            released = true;
          },
        },
      ),
    );
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    const result = await api.sendChatMessage(
      "demo",
      { id: MESSAGE_ID, text: "Why?" },
      { signal: controller.signal },
    );
    if (result.status !== 200) throw new Error("A stream was expected.");
    const types: string[] = [];
    for await (const event of result.stream) {
      types.push(event.type);
      controller.abort();
    }

    expect(types).toEqual(["delta"]);
    expect(released).toBe(true);
  });

  it("gives the first event while the stream is open and the rest is not sent yet", async () => {
    const held = heldStream();
    const { transport } = recording(() => held.response);
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    const result = await api.sendChatMessage("demo", {
      id: MESSAGE_ID,
      text: "Why?",
    });
    if (result.status !== 200) throw new Error("A stream was expected.");
    const reader = result.stream[Symbol.asyncIterator]();
    held.send(frame({ type: "delta", text: "It is " }));

    expect(await reader.next()).toEqual({
      done: false,
      value: { type: "delta", text: "It is " },
    });
    expect(held.isReleased()).toBe(false);

    held.send(frame(done));
    held.close();
    expect(await reader.next()).toEqual({ done: false, value: done });
    expect(await reader.next()).toEqual({ done: true, value: undefined });
  });

  it("is cancelled while the reader waits for the next event: the body is released, nothing more arrives, nothing is sent again", async () => {
    const controller = new AbortController();
    const held = heldStream();
    const { requests, transport } = recording(() => held.response);
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    const result = await api.sendChatMessage(
      "demo",
      { id: MESSAGE_ID, text: "Why?" },
      { signal: controller.signal },
    );
    if (result.status !== 200) throw new Error("A stream was expected.");
    const reader = result.stream[Symbol.asyncIterator]();
    held.send(frame({ type: "delta", text: "It is " }));
    await reader.next();
    // Nothing more was sent, so this read is waiting when the signal comes.
    const waiting = reader.next();
    controller.abort();

    expect(await waiting).toEqual({ done: true, value: undefined });
    expect(held.isReleased()).toBe(true);
    expect(await reader.next()).toEqual({ done: true, value: undefined });
    expect(requests).toHaveLength(1);
  });

  it("is not opened for an error answer: the result holds the problem", async () => {
    const busy: Problem = {
      title: "An answer is already in progress",
      status: 409,
      code: "answer-in-progress",
    };
    const { transport } = recording(() => problem(busy));
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    const result = await api.sendChatMessage("demo", {
      id: MESSAGE_ID,
      text: "Why?",
    });

    expect(result.status).toBe(409);
    if (result.status === 409) expect(result.data).toEqual(busy);
  });
});

describe("the generated types", () => {
  // The type check tests this: a call that compiles is an unused directive.
  it("refuse a request and a field that the spec does not have", async () => {
    const { requests, transport } = recording(() => json(openPoint));
    const api = createApiClient({ baseUrl: BASE_URL, transport });

    await api.putReviewPointDecision("demo", "rp-1", {
      // @ts-expect-error -- "postponed" is not an outcome of the spec
      outcome: "postponed",
    });
    // The object lands where the id belongs, so the call fails at run time too.
    await expect(
      // @ts-expect-error -- the id of the review point is missing
      api.putReviewPointDecision("demo", { outcome: "accepted" }),
    ).rejects.toBeInstanceOf(RangeError);
    // @ts-expect-error -- a chat message needs its text
    await api.sendChatMessage("demo", { id: MESSAGE_ID });
    const result = await api.getCase("demo");
    // @ts-expect-error -- a case has no field "name"
    if (result.status === 200) expect(result.data.name).toBeUndefined();

    expect(requests).toHaveLength(3);
  });
});
