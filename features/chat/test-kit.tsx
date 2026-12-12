import { fireEvent, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { QueryProvider } from "@/app/cases/query-provider";
import { Chat } from "@/features/chat/chat";
import { ChatSession } from "@/features/chat/chat-session";
import {
  type ApiClient,
  type ChatMessage,
  type ChatStreamEvent,
  createApiClient,
} from "@/lib/api/client";
import { ApiClientProvider } from "@/lib/api/provider";
import { CHAT_ANSWERS } from "@/lib/demo-data/fixtures";
import { wait } from "@/lib/mock-api/component-test-kit";
import { BASE_URL, openMock } from "@/lib/mock-api/test-kit";

export const MESSAGES = { name: "Messages" };
export const FIELD = { name: "Message" };

export const QUESTION: ChatMessage = {
  id: "3f0c1c5e-8a55-4d0b-9b1e-0d6c1a2f4e10",
  role: "user",
  text: "Why is the motor vehicle figure flagged?",
  createdAt: "2025-08-14T03:21:05.000Z",
};

export const ANSWER: ChatMessage = {
  id: "9a7b2d14-55c3-4f6e-8d21-7b3e5c9f0a42",
  role: "assistant",
  text: "It is 48% higher than last year.\nNo logbook is on file.",
  createdAt: "2025-08-14T03:21:09.000Z",
  inReplyTo: QUESTION.id,
};

export const HISTORY = [QUESTION, ANSWER];
export const AS_SHOWN = [
  ["You", QUESTION.text],
  ["Assistant", ANSWER.text],
];

// What the mock answers to `QUESTION.text`.
export const MOCK_ANSWER = CHAT_ANSWERS[0].text;

export function page(
  api: ApiClient,
  {
    caseId = "demo",
    chat = <Chat />,
  }: { caseId?: string; chat?: ReactNode } = {},
) {
  return (
    <QueryProvider>
      <ApiClientProvider client={api}>
        <ChatSession caseId={caseId}>{chat}</ChatSession>
      </ApiClientProvider>
    </QueryProvider>
  );
}

export function mockWith(messages: ChatMessage[]) {
  const kit = openMock();
  kit.storage.write({ ...kit.storage.read(), messages });
  const requests: Request[] = [];
  const api = createApiClient({
    baseUrl: BASE_URL,
    transport: (request) => {
      // A copy: the mock reads the body of the request it is given.
      requests.push(request.clone());
      return kit.mock.transport(request);
    },
  });
  return { ...kit, api, requests };
}

export function history(messages: ChatMessage[]): Response {
  return Response.json(messages);
}

export function list(): HTMLElement {
  return screen.getByRole("list", MESSAGES);
}

export function shown(): (string | null)[][] {
  return within(list())
    .getAllByRole("listitem")
    .map((message) => Array.from(message.children, (part) => part.textContent));
}

export function field(): HTMLTextAreaElement {
  return screen.getByRole<HTMLTextAreaElement>("textbox", FIELD);
}

export function type(text: string): void {
  fireEvent.change(field(), { target: { value: text } });
}

// False when the page took the key for itself.
export function pressEnter(init: KeyboardEventInit = {}): boolean {
  return fireEvent.keyDown(field(), { key: "Enter", ...init });
}

export function ask(text: string): void {
  type(text);
  pressEnter();
}

export function posts(requests: Request[]): Request[] {
  return requests.filter(({ method }) => method === "POST");
}

// An answer stream that a test feeds event by event.
export function heldAnswer() {
  const encoder = new TextEncoder();
  let feed: ReadableStreamDefaultController<Uint8Array> | undefined;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      feed = controller;
    },
  });
  return {
    response: new Response(body, {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    }),
    async send(event: ChatStreamEvent) {
      feed?.enqueue(
        encoder.encode(
          `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`,
        ),
      );
      await wait();
    },
    // The stream ends with no last event.
    async close() {
      feed?.close();
      await wait();
    },
    async breakOff() {
      feed?.error(new TypeError("The connection was lost."));
      await wait();
    },
  };
}

export function refusal(status: number, code: string): Response {
  return Response.json(
    { title: "A refusal", status, code },
    { status, headers: { "content-type": "application/problem+json" } },
  );
}
