import { describe, expect, it } from "vitest";
import {
  ANSWERS_OF_THE_SPEC,
  checkAnswer,
  problemsOf,
  schemaOf,
} from "@/lib/mock-api/spec-contract";

// A check that accepts everything would hide a drift of the mock.

const BASE = "https://api.example.test/v1";
const QUESTION_ID = "3f0c1c5e-8a55-4d0b-9b1e-0d6c1a2f4e10";

const demoCase = {
  id: "demo",
  clientName: "Demo Joinery Pty Ltd",
  financialYear: 2025,
};
const point = {
  id: "rp-1",
  title: "Motor vehicle expenses are up 48% on last year",
  finding: "No logbook is on file.",
  figure: { label: "Motor vehicle expenses", amountCents: 1845000 },
  document: { name: "General ledger FY2025.xlsx" },
  suggestion: "Ask the client for the logbook.",
  decision: null,
};
const answer = {
  id: "9a7b2d14-55c3-4f6e-8d21-7b3e5c9f0a42",
  role: "assistant",
  text: "It is 48% higher.",
  createdAt: "2025-08-14T03:21:09Z",
  inReplyTo: QUESTION_ID,
};
const notFound = {
  title: "The case was not found",
  status: 404,
  code: "case-not-found",
};

function get(path: string): Request {
  return new Request(`${BASE}${path}`);
}

function post(path: string): Request {
  return new Request(`${BASE}${path}`, { method: "POST" });
}

function answered(body: unknown, status = 200, type = "application/json") {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": type },
  });
}

function frame(data: Record<string, unknown>, name = String(data.type)) {
  return `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

function streamed(...frames: string[]): Response {
  return new Response(frames.join(""), {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

const delta = frame({ type: "delta", text: "It is 48% higher." });
const done = frame({ type: "done", message: answer });

describe("the spec, as the check reads it", () => {
  it("names 26 answers of eight operations", () => {
    expect(ANSWERS_OF_THE_SPEC).toHaveLength(26);
    expect(
      new Set(ANSWERS_OF_THE_SPEC.map((answer) => answer.split(" ")[0])).size,
    ).toBe(8);
  });
});

describe("a schema of the spec", () => {
  it.each([
    ["Case", demoCase],
    ["ReviewPoint", point],
    [
      "ReviewPoint",
      {
        ...point,
        decision: { outcome: "rejected", decidedAt: "2025-08-14T03:20:00Z" },
      },
    ],
    ["ChatMessage", answer],
    ["Problem", notFound],
    ["ChatStreamEvent", { type: "delta", text: "It is " }],
    ["ChatStreamEvent", { type: "done", message: answer }],
    ["Case", { ...demoCase, note: "a field the spec does not name" }],
  ])("%s accepts data that follows it", (name, data) => {
    expect(problemsOf(schemaOf(name), data)).toBe("");
  });

  it.each([
    ["Case", "a required field is missing", { id: "demo" }],
    [
      "Case",
      "a text is where a number belongs",
      { ...demoCase, financialYear: "2025" },
    ],
    [
      "Case",
      "an id breaks the pattern behind a $ref",
      { ...demoCase, id: "demo/chat" },
    ],
    [
      "ReviewPoint",
      "the decision is neither a decision nor null",
      { ...point, decision: "accepted" },
    ],
    [
      "ReviewPoint",
      "the decision is missing",
      { ...point, decision: undefined },
    ],
    [
      "ReviewPoint",
      "an outcome is not in the enum",
      {
        ...point,
        decision: { outcome: "postponed", decidedAt: "2025-08-14T03:20:00Z" },
      },
    ],
    [
      "ReviewPoint",
      "a time has no time zone",
      {
        ...point,
        decision: { outcome: "accepted", decidedAt: "2025-08-14T03:20:00" },
      },
    ],
    [
      "ReviewPoint",
      "a date does not exist",
      {
        ...point,
        decision: { outcome: "accepted", decidedAt: "2025-02-30T03:20:00Z" },
      },
    ],
    [
      "ReviewPoint",
      "cents have a fraction",
      { ...point, figure: { label: "x", amountCents: 1.5 } },
    ],
    ["ChatMessage", "an id is no UUID", { ...answer, id: "message-1" }],
    [
      "Problem",
      "a code is not in the enum",
      { ...notFound, code: "not-found" },
    ],
    ["Problem", "a status is below 400", { ...notFound, status: 200 }],
    ["ChatStreamEvent", "the type is unknown", { type: "stop" }],
    ["ChatStreamEvent", "a delta has no text", { type: "delta" }],
    [
      "ChatStreamEvent",
      "a done has the fields of a delta",
      { type: "done", text: "It is " },
    ],
  ])("%s refuses data in which %s", (name, _what, data) => {
    expect(problemsOf(schemaOf(name), data)).not.toBe("");
  });
});

describe("an answer", () => {
  it.each([
    ["a body in JSON", get("/cases/demo"), answered(demoCase), "getCase 200"],
    [
      "a list",
      get("/cases/demo/review-points"),
      answered([point]),
      "listReviewPoints 200",
    ],
    [
      "a problem",
      get("/cases/other"),
      answered(notFound, 404, "application/problem+json"),
      "getCase 404",
    ],
    [
      "no body",
      post("/demo/reset"),
      new Response(null, { status: 204 }),
      "resetDemo 204",
    ],
    [
      "a charset of UTF-8 beside the media type",
      get("/cases/demo"),
      answered(demoCase, 200, "application/json; charset=utf-8"),
      "getCase 200",
    ],
    [
      "the media type in capital letters",
      get("/cases/demo"),
      answered(demoCase, 200, "Application/JSON;charset=UTF-8"),
      "getCase 200",
    ],
    [
      "a stream that ends with done",
      post("/cases/demo/chat/messages"),
      streamed(delta, done),
      "sendChatMessage 200",
    ],
    [
      "a stream of one error event",
      post("/cases/demo/chat/messages"),
      streamed(
        frame({
          type: "error",
          problem: {
            title: "The answer failed",
            status: 500,
            code: "answer-failed",
          },
        }),
      ),
      "sendChatMessage 200",
    ],
  ])("with %s is accepted", async (_what, request, response, name) => {
    expect(await checkAnswer(request, response)).toBe(name);
  });

  it.each([
    [
      "a status the operation does not have",
      get("/cases/demo"),
      answered(
        { title: "x", status: 500, code: "server-error" },
        500,
        "application/problem+json",
      ),
      "does not name the answer getCase 500",
    ],
    [
      "a request the spec does not have",
      post("/cases/demo"),
      answered(demoCase),
      "no request POST",
    ],
    [
      "a problem sent as application/json",
      get("/cases/other"),
      answered(notFound, 404),
      "content type application/json",
    ],
    [
      "another charset",
      get("/cases/demo"),
      answered(demoCase, 200, "application/json; charset=latin1"),
      "content type",
    ],
    [
      "a parameter that is not a charset",
      get("/cases/demo"),
      answered(demoCase, 200, "application/json; version=2"),
      "content type",
    ],
    [
      "no content type",
      get("/cases/demo"),
      new Response(JSON.stringify(demoCase)),
      "content type",
    ],
    [
      "a body that breaks the schema",
      get("/cases/demo"),
      answered({ id: "demo" }),
      "must have required property 'clientName'",
    ],
    [
      "one wrong item in a list",
      get("/cases/demo/review-points"),
      answered([point, { ...point, decision: {} }]),
      "body/1/decision",
    ],
    [
      "an object where a list belongs",
      get("/cases/demo/review-points"),
      answered(point),
      "must be array",
    ],
    [
      "a content type where the spec has no body",
      post("/demo/reset"),
      new Response(null, {
        status: 204,
        headers: { "content-type": "application/json" },
      }),
      "no body",
    ],
  ])("with %s is refused", async (_what, request, response, reason) => {
    await expect(checkAnswer(request, response)).rejects.toThrow(reason);
  });
});

describe("an answer stream", () => {
  it.each([
    [
      "an event whose data breaks the schema",
      [frame({ type: "delta" }), done],
      "Event 1",
    ],
    [
      "a done whose message is not valid",
      [delta, frame({ type: "done", message: { ...answer, id: "a-1" } })],
      'must match format "uuid"',
    ],
    [
      "an event name the contract does not have",
      [frame({ type: "delta", text: "x" }, "message"), done],
      "Not an event of the contract",
    ],
    [
      "the data of another event under a name",
      [frame({ type: "delta", text: "It is 48% higher." }, "done")],
      "holds the data of another",
    ],
    [
      "an event after the last one",
      [delta, done, delta],
      "follows the last one",
    ],
    ["no last event", [delta], "ends without done or error"],
    ["nothing at all", [], "ends without done or error"],
    [
      "a done whose text is not the deltas joined",
      [frame({ type: "delta", text: "It is " }), done],
      "not the deltas joined",
    ],
    [
      "an id line, which would let a reader resume",
      [`id: 1\n${delta}`, done],
      "Not an event of the contract",
    ],
    [
      "a retry line",
      [`retry: 1000\n\n`, delta, done],
      "Not an event of the contract",
    ],
    [
      "data spread over two lines",
      ['event: delta\ndata: {"type":"delta",\ndata: "text":"x"}\n\n', done],
      "Not an event of the contract",
    ],
  ])("with %s is refused", async (_what, frames, reason) => {
    const request = post("/cases/demo/chat/messages");

    await expect(checkAnswer(request, streamed(...frames))).rejects.toThrow(
      reason,
    );
  });
});
