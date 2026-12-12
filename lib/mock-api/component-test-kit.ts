import { act } from "@testing-library/react";
import { vi } from "vitest";
import { createApiClient } from "@/lib/api/client";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";
import { BASE_URL } from "@/lib/mock-api/test-kit";

// The query library tells React of an answer in a timer of its own.
export async function wait(ms = 0): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

// The query library sets its timer while the clock of the test runs the
// timer of the mock, and such a timer is due 1 ms later.
export async function waitForTheMock(): Promise<void> {
  await wait(MOCK_TIMING.answerMs);
  await wait(1);
}

export function server() {
  const requests: Request[] = [];
  const answers: ((answer: Response | Error) => void)[] = [];
  const api = createApiClient({
    baseUrl: BASE_URL,
    transport: (request) => {
      requests.push(request);
      return new Promise<Response>((resolve, reject) => {
        answers.push((answer) => {
          if (answer instanceof Error) reject(answer);
          else resolve(answer);
        });
      });
    },
  });
  const answer = async (given: Response | Error) => {
    answers.shift()?.(given);
    await wait();
  };
  return { api, requests, answer };
}

export function problem(status: number): Response {
  return Response.json(
    { title: "A problem", status, code: "problem" },
    { status, headers: { "content-type": "application/problem+json" } },
  );
}
