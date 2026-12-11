// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANSWERS_OF_THE_SPEC,
  checkAnswer,
  parameterSchema,
  problemsOf,
  requestBodySchema,
} from "@/lib/mock-api/spec-contract";
import {
  BASE_URL,
  OTHER_QUESTION_ID,
  openMock,
  QUESTION_ID,
  settled,
} from "@/lib/mock-api/test-kit";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2025-08-14T03:20:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

type Mock = ReturnType<typeof openMock>["mock"];
type Exchange = { request: Request; response: Response };

const DECISION = "/cases/demo/review-points/rp-1/decision";
const MESSAGES = "/cases/demo/chat/messages";
const ANSWER = `${MESSAGES}/${QUESTION_ID}/answer`;
const question = {
  id: QUESTION_ID,
  text: "Why is the motor vehicle figure flagged?",
};

function requestTo(method: string, path: string, body?: unknown): Request {
  return new Request(`${BASE_URL}${path}`, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { "content-type": "application/json" },
          body: typeof body === "string" ? body : JSON.stringify(body),
        }),
  });
}

// No client in between: the real request and the answer as the mock made it.
async function exchange(
  mock: Mock,
  method: string,
  path: string,
  body?: unknown,
): Promise<Exchange> {
  const request = requestTo(method, path, body);
  return { request, response: await settled(mock.transport(request)) };
}

const SCENARIOS: Partial<Record<string, (mock: Mock) => Promise<Exchange>>> = {
  "getCase 200": (mock) => exchange(mock, "GET", "/cases/demo"),
  "getCase 400": (mock) => exchange(mock, "GET", `/cases/${"a".repeat(65)}`),
  "getCase 404": (mock) => exchange(mock, "GET", "/cases/other"),

  "listReviewPoints 200": async (mock) => {
    await exchange(mock, "PUT", DECISION, {
      outcome: "rejected",
      note: "Receipt requested.",
    });
    return exchange(mock, "GET", "/cases/demo/review-points");
  },
  "listReviewPoints 400": (mock) =>
    exchange(mock, "GET", "/cases/demo.case/review-points"),
  "listReviewPoints 404": (mock) =>
    exchange(mock, "GET", "/cases/other/review-points"),

  "putReviewPointDecision 200": (mock) =>
    exchange(mock, "PUT", DECISION, { outcome: "accepted" }),
  "putReviewPointDecision 400": (mock) =>
    exchange(mock, "PUT", DECISION, { outcome: "accepted", note: "Why?" }),
  "putReviewPointDecision 404": (mock) =>
    exchange(mock, "PUT", "/cases/demo/review-points/rp-99/decision", {
      outcome: "accepted",
    }),
  "putReviewPointDecision 500": (mock) => {
    mock.failNextSave();
    return exchange(mock, "PUT", DECISION, { outcome: "accepted" });
  },

  "deleteReviewPointDecision 204": (mock) => exchange(mock, "DELETE", DECISION),
  "deleteReviewPointDecision 400": (mock) =>
    exchange(mock, "DELETE", "/cases/demo/review-points/rp_1/decision"),
  "deleteReviewPointDecision 404": (mock) =>
    exchange(mock, "DELETE", "/cases/demo/review-points/rp-99/decision"),
  "deleteReviewPointDecision 500": (mock) => {
    mock.failNextSave();
    return exchange(mock, "DELETE", DECISION);
  },

  "listChatMessages 200": async (mock) => {
    await exchange(mock, "POST", MESSAGES, question);
    return exchange(mock, "GET", MESSAGES);
  },
  "listChatMessages 400": (mock) =>
    exchange(mock, "GET", "/cases/de%20mo/chat/messages"),
  "listChatMessages 404": (mock) =>
    exchange(mock, "GET", "/cases/other/chat/messages"),

  "sendChatMessage 200": (mock) => exchange(mock, "POST", MESSAGES, question),
  "sendChatMessage 400": (mock) =>
    exchange(mock, "POST", MESSAGES, { id: QUESTION_ID }),
  "sendChatMessage 404": (mock) =>
    exchange(mock, "POST", "/cases/other/chat/messages", question),
  "sendChatMessage 409": async (mock) => {
    await exchange(mock, "POST", MESSAGES, question);
    return exchange(mock, "POST", MESSAGES, question);
  },

  "requestChatAnswer 200": async (mock) => {
    mock.failNextAnswer();
    await exchange(mock, "POST", MESSAGES, question);
    return exchange(mock, "POST", ANSWER);
  },
  "requestChatAnswer 400": (mock) =>
    exchange(mock, "POST", `${MESSAGES}/question-1/answer`),
  "requestChatAnswer 404": (mock) => exchange(mock, "POST", ANSWER),
  "requestChatAnswer 409": async (mock) => {
    await exchange(mock, "POST", MESSAGES, question);
    return exchange(mock, "POST", ANSWER);
  },

  "resetDemo 204": (mock) => exchange(mock, "POST", "/demo/reset"),
};

describe("every answer the spec names", () => {
  it("has a way to get it from the mock, and the mock is asked for no other", () => {
    expect(ANSWERS_OF_THE_SPEC).toHaveLength(26);
    expect(Object.keys(SCENARIOS).sort()).toEqual(
      [...ANSWERS_OF_THE_SPEC].sort(),
    );
  });

  it.each(ANSWERS_OF_THE_SPEC)(
    "%s is given by the mock as the spec describes it",
    async (answer) => {
      const scenario = SCENARIOS[answer];
      if (scenario === undefined) throw new Error(`No scenario for ${answer}.`);

      const { request, response } = await scenario(openMock().mock);

      expect(await checkAnswer(request, response)).toBe(answer);
    },
  );
});

describe("the answer stream as it is sent", () => {
  async function bodyOf(mock: Mock, path: string, body?: unknown) {
    const { request, response } = await exchange(mock, "POST", path, body);
    const text = await response.clone().text();
    await checkAnswer(request, response);
    return text;
  }

  it("is deltas and one done, whose text is the deltas joined and whose message is the stored one", async () => {
    const { mock } = openMock();

    const text = await bodyOf(mock, MESSAGES, question);

    const names = [...text.matchAll(/^event: (\w+)$/gm)].map(
      ([, name]) => name,
    );
    expect(names.length).toBeGreaterThan(2);
    expect(names.at(-1)).toBe("done");
    expect(new Set(names.slice(0, -1))).toEqual(new Set(["delta"]));
    expect(text).not.toMatch(/^(?:id|retry):/m);
    const history = await exchange(mock, "GET", MESSAGES);
    const stored = (await history.response.json()) as unknown[];
    expect(text.endsWith(`"message":${JSON.stringify(stored[1])}}\n\n`)).toBe(
      true,
    );
  });

  it("ends with one error event when the answer fails, after what was already sent", async () => {
    const { mock } = openMock();
    mock.failNextAnswer();

    const text = await bodyOf(mock, MESSAGES, question);

    const names = [...text.matchAll(/^event: (\w+)$/gm)].map(
      ([, name]) => name,
    );
    expect(names).toEqual(["delta", "error"]);
    expect(text).toContain('"code":"answer-failed"');
  });

  it("is the same contract when the answer is asked for again", async () => {
    const { mock } = openMock();
    mock.failNextAnswer();
    await exchange(mock, "POST", MESSAGES, question);

    const text = await bodyOf(mock, ANSWER);

    expect(text).toMatch(/\nevent: done\ndata: .+\n\n$/);
  });
});

describe("a problem", () => {
  it.each([
    ["GET", "/cases/demo.case", undefined, "invalid-request"],
    ["GET", "/cases/other", undefined, "case-not-found"],
    [
      "DELETE",
      "/cases/demo/review-points/rp-99/decision",
      undefined,
      "review-point-not-found",
    ],
    [
      "POST",
      `${MESSAGES}/${OTHER_QUESTION_ID}/answer`,
      undefined,
      "message-not-found",
    ],
  ])("of %s %s has the code %s", async (method, path, body, code) => {
    const { request, response } = await exchange(
      openMock().mock,
      method,
      path,
      body,
    );
    const problem = (await response.clone().json()) as Record<string, unknown>;

    await checkAnswer(request, response);
    expect(problem.code).toBe(code);
    expect(problem.status).toBe(response.status);
    expect(problem).not.toHaveProperty("type");
  });

  it("names every conflict of the chat by its own code", async () => {
    const { mock } = openMock();
    const codeOf = async ({ request, response }: Exchange) => {
      const problem = (await response.clone().json()) as { code: string };
      await checkAnswer(request, response);
      return problem.code;
    };

    await exchange(mock, "POST", MESSAGES, question);
    const exists = await exchange(mock, "POST", MESSAGES, question);
    const answered = await exchange(mock, "POST", ANSWER);
    const open = requestTo("POST", MESSAGES, {
      id: OTHER_QUESTION_ID,
      text: "And?",
    });
    void mock.transport(open);
    await vi.advanceTimersByTimeAsync(250);
    const busy = requestTo(
      "POST",
      ANSWER.replace(QUESTION_ID, OTHER_QUESTION_ID),
    );
    const pending = mock.transport(busy);
    await vi.advanceTimersByTimeAsync(200);

    expect(await codeOf(exists)).toBe("message-exists");
    expect(await codeOf(answered)).toBe("answer-exists");
    expect(await codeOf({ request: busy, response: await pending })).toBe(
      "answer-in-progress",
    );
  });
});

// The mock checks requests by hand; the schemas of the spec must agree.
describe("the checks of the mock agree with the schemas of the spec", () => {
  const isRefused = async (method: string, path: string, body?: unknown) => {
    const { request, response } = await exchange(
      openMock().mock,
      method,
      path,
      body,
    );
    await checkAnswer(request, response);
    return response.status === 400;
  };

  it.each([
    ["an accepted decision", { outcome: "accepted" }],
    ["a rejected decision", { outcome: "rejected" }],
    [
      "a rejection with a note",
      { outcome: "rejected", note: "Receipt requested." },
    ],
    ["a note of one character", { outcome: "rejected", note: "?" }],
    [
      "a note of 500 characters",
      { outcome: "rejected", note: "n".repeat(500) },
    ],
    [
      "a note of 501 characters",
      { outcome: "rejected", note: "n".repeat(501) },
    ],
    [
      "a note of 500 emoji, each two UTF-16 units",
      { outcome: "rejected", note: "🙂".repeat(500) },
    ],
    ["a note of 501 emoji", { outcome: "rejected", note: "🙂".repeat(501) }],
    ["an empty note", { outcome: "rejected", note: "" }],
    ["a note that is a number", { outcome: "rejected", note: 5 }],
    ["a note that is null", { outcome: "rejected", note: null }],
    ["an outcome the contract does not have", { outcome: "postponed" }],
    ["no outcome", { note: "Why?" }],
    [
      "a field the contract does not name",
      { outcome: "accepted", reviewer: "A" },
    ],
    ["a list", [{ outcome: "accepted" }]],
    ["a text", "accepted"],
    ["null", null],
  ])("a decision that is %s", async (_what, body) => {
    const bySpec = problemsOf(
      requestBodySchema("putReviewPointDecision"),
      body,
    );

    expect(await isRefused("PUT", DECISION, body)).toBe(bySpec !== "");
  });

  it("but for the one rule the schema cannot hold: a note with an accepted decision", async () => {
    const body = { outcome: "accepted", note: "Why?" };

    expect(problemsOf(requestBodySchema("putReviewPointDecision"), body)).toBe(
      "",
    );
    expect(await isRefused("PUT", DECISION, body)).toBe(true);
  });

  it.each([
    ["a message", question],
    [
      "an id in capital letters",
      { id: QUESTION_ID.toUpperCase(), text: "Why?" },
    ],
    ["a text of one character", { id: QUESTION_ID, text: "?" }],
    ["a text of 2000 characters", { id: QUESTION_ID, text: "t".repeat(2000) }],
    ["a text of 2001 characters", { id: QUESTION_ID, text: "t".repeat(2001) }],
    ["a text of 2000 emoji", { id: QUESTION_ID, text: "🙂".repeat(2000) }],
    ["an empty text", { id: QUESTION_ID, text: "" }],
    ["no text", { id: QUESTION_ID }],
    ["a text that is a list", { id: QUESTION_ID, text: ["Why?"] }],
    ["an id that is no UUID", { id: "question-1", text: "Why?" }],
    ["an id one digit short", { id: QUESTION_ID.slice(1), text: "Why?" }],
    [
      "an id with a letter that is no hex digit",
      { id: QUESTION_ID.replace("3", "g"), text: "Why?" },
    ],
    ["no id", { text: "Why?" }],
    ["a field the contract does not name", { ...question, role: "user" }],
    ["a number", 5],
  ])("a message that is %s", async (_what, body) => {
    const bySpec = problemsOf(requestBodySchema("sendChatMessage"), body);

    expect(await isRefused("POST", MESSAGES, body)).toBe(bySpec !== "");
  });

  it("a body that is not JSON is refused", async () => {
    expect(await isRefused("PUT", DECISION, "{ not json")).toBe(true);
    expect(await isRefused("POST", MESSAGES, "")).toBe(true);
  });

  it.each([
    "demo",
    "other",
    "A1-b2",
    "a".repeat(64),
    "a".repeat(65),
    "demo.case",
    "under_score",
    "café",
    "two words",
    "demo/chat",
    "100%",
  ])("the id %j of a case or of a review point", async (id) => {
    const asCase = problemsOf(parameterSchema("CaseId"), id);
    const asPoint = problemsOf(parameterSchema("PointId"), id);
    const inPath = encodeURIComponent(id);

    expect(await isRefused("GET", `/cases/${inPath}`)).toBe(asCase !== "");
    expect(
      await isRefused("DELETE", `/cases/demo/review-points/${inPath}/decision`),
    ).toBe(asPoint !== "");
  });

  it("an id is read the way a server reads a path: decoded first", async () => {
    expect(await isRefused("GET", "/cases/%64emo")).toBe(false);
    expect(await isRefused("GET", "/cases/demo%")).toBe(true);
    expect(await isRefused("GET", "/cases/%E0%A4%A")).toBe(true);
  });

  it.each([
    QUESTION_ID,
    QUESTION_ID.toUpperCase(),
    "question-1",
    QUESTION_ID.slice(1),
    `${QUESTION_ID}0`,
    QUESTION_ID.replaceAll("-", ""),
  ])("the id %j of a message", async (id) => {
    const bySpec = problemsOf(parameterSchema("MessageId"), id);

    expect(await isRefused("POST", `${MESSAGES}/${id}/answer`)).toBe(
      bySpec !== "",
    );
  });
});
