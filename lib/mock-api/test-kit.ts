import { vi } from "vitest";
import { type ChatStreamEvent, createApiClient } from "@/lib/api/client";
import { openDemoStorage } from "@/lib/demo-data/storage";
import {
  createMockApi,
  MOCK_BASE_PATH,
  type MockApiOptions,
} from "@/lib/mock-api/mock-api";

export const BASE_URL = `http://localhost:3000${MOCK_BASE_PATH}`;

export const QUESTION_ID = "3f0c1c5e-8a55-4d0b-9b1e-0d6c1a2f4e10";
export const OTHER_QUESTION_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

export function openMock(
  session = "session-one",
  options: Omit<MockApiOptions, "storage"> = {},
) {
  const storage = openDemoStorage(window.sessionStorage, session);
  const mock = createMockApi({ storage, ...options });
  const api = createApiClient({ baseUrl: BASE_URL, transport: mock.transport });
  return { storage, mock, api };
}

export async function settled<T>(pending: Promise<T>): Promise<T> {
  const [result] = await Promise.all([pending, vi.runAllTimersAsync()]);
  return result;
}

export async function eventsOf(
  stream: AsyncIterable<ChatStreamEvent>,
): Promise<ChatStreamEvent[]> {
  const events: ChatStreamEvent[] = [];
  for await (const event of stream) events.push(event);
  return events;
}

export function outcomeOf(pending: Promise<unknown>): Promise<unknown> {
  return pending.then(
    (result) => result,
    (thrown: unknown) => thrown,
  );
}
