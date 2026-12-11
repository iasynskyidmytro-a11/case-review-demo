import type { Problem, ProblemCode } from "@/lib/api/client";

const PROBLEMS: Record<ProblemCode, readonly [status: number, title: string]> =
  {
    "invalid-request": [400, "The request is not valid"],
    "case-not-found": [404, "The case was not found"],
    "review-point-not-found": [404, "The review point was not found"],
    "message-not-found": [404, "The message was not found"],
    "message-exists": [409, "The message is already stored"],
    "answer-in-progress": [409, "An answer is already in progress"],
    "answer-exists": [409, "The message already has an answer"],
    "server-error": [500, "The change was not saved"],
    "answer-failed": [500, "The answer failed"],
  };

export function problemOf(code: ProblemCode, detail?: string): Problem {
  const [status, title] = PROBLEMS[code];
  return detail === undefined
    ? { title, status, code }
    : { title, status, detail, code };
}

export function problem(code: ProblemCode, detail?: string): Response {
  const body = problemOf(code, detail);
  return new Response(JSON.stringify(body), {
    status: body.status,
    headers: { "content-type": "application/problem+json" },
  });
}

export function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}
