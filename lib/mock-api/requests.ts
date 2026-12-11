import type { ChatMessageInput, DecisionInput } from "@/lib/api/client";

export const MOCK_BASE_PATH = "/v1";

export type Operation =
  | "getCase"
  | "listReviewPoints"
  | "putReviewPointDecision"
  | "deleteReviewPointDecision"
  | "listChatMessages"
  | "sendChatMessage"
  | "requestChatAnswer"
  | "resetDemo";

export type Route = {
  operation: Operation;
  // An id the path of the operation does not have is an empty string.
  caseId: string;
  pointId: string;
  messageId: string;
  invalid: string | undefined;
};

const DECISION = /^\/cases\/([^/]+)\/review-points\/([^/]+)\/decision$/;
const MESSAGES = /^\/cases\/([^/]+)\/chat\/messages$/;
const ANSWER = /^\/cases\/([^/]+)\/chat\/messages\/([^/]+)\/answer$/;

// The second id is a message in the path of an answer, else a review point.
const ROUTES: readonly (readonly [string, RegExp, Operation])[] = [
  ["GET", /^\/cases\/([^/]+)$/, "getCase"],
  ["GET", /^\/cases\/([^/]+)\/review-points$/, "listReviewPoints"],
  ["PUT", DECISION, "putReviewPointDecision"],
  ["DELETE", DECISION, "deleteReviewPointDecision"],
  ["GET", MESSAGES, "listChatMessages"],
  ["POST", MESSAGES, "sendChatMessage"],
  ["POST", ANSWER, "requestChatAnswer"],
  ["POST", /^\/demo\/reset$/, "resetDemo"],
];

const RESOURCE_ID = /^[A-Za-z0-9-]{1,64}$/;
// Taken in any case and passed on in small letters: one UUID is one message.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NOTE_MAX = 500;
const TEXT_MAX = 2000;

function invalidId(
  caseId: string,
  pointId: string,
  messageId: string,
): string | undefined {
  if (caseId !== "" && !RESOURCE_ID.test(caseId)) {
    return "The id of a case is 1 to 64 letters, digits and hyphens.";
  }
  if (pointId !== "" && !RESOURCE_ID.test(pointId)) {
    return "The id of a review point is 1 to 64 letters, digits and hyphens.";
  }
  if (messageId !== "" && !UUID.test(messageId)) {
    return "The id of a message must be a UUID.";
  }
  return undefined;
}

// An id that cannot be decoded keeps its `%` and so fails the check of ids.
function decoded(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

export function routeOf(request: Request): Route {
  const { pathname } = new URL(request.url);
  const path = pathname.startsWith(`${MOCK_BASE_PATH}/`)
    ? pathname.slice(MOCK_BASE_PATH.length)
    : "";
  for (const [method, form, operation] of ROUTES) {
    const match = method === request.method ? form.exec(path) : null;
    if (match === null) continue;
    const [, caseId = "", second = ""] = match.map(decoded);
    const pointId = operation === "requestChatAnswer" ? "" : second;
    const messageId =
      operation === "requestChatAnswer" ? second.toLowerCase() : "";
    const invalid = invalidId(caseId, pointId, messageId);
    return { operation, caseId, pointId, messageId, invalid };
  }
  throw new TypeError(`The API has no request ${request.method} ${pathname}.`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// JSON Schema counts characters, `length` counts UTF-16 units.
function hasLength(text: unknown, max: number): text is string {
  if (typeof text !== "string") return false;
  const { length } = Array.from(text);
  return length >= 1 && length <= max;
}

// Each of the two gives the input, or what is wrong with it.

export function decisionInput(body: unknown): DecisionInput | string {
  if (!isRecord(body)) return "The body must be a JSON object.";
  const { outcome, note } = body;
  if (outcome !== "accepted" && outcome !== "rejected") {
    return 'The outcome must be "accepted" or "rejected".';
  }
  if (note === undefined) return { outcome };
  if (!hasLength(note, NOTE_MAX)) {
    return `A note is a text of 1 to ${String(NOTE_MAX)} characters.`;
  }
  if (outcome === "accepted") {
    return "A note is allowed only with a rejected decision.";
  }
  return { outcome, note };
}

export function chatMessageInput(body: unknown): ChatMessageInput | string {
  if (!isRecord(body)) return "The body must be a JSON object.";
  const { id, text } = body;
  if (typeof id !== "string" || !UUID.test(id)) {
    return "The id of a message must be a UUID.";
  }
  if (!hasLength(text, TEXT_MAX)) {
    return `A message is a text of 1 to ${String(TEXT_MAX)} characters.`;
  }
  return { id: id.toLowerCase(), text };
}
