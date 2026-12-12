import type {
  ChatMessage,
  ChatMessageInput,
  ChatStreamEvent,
} from "@/lib/api/client";
import {
  CHAT_ANSWERS,
  CHAT_JOKES,
  DEFAULT_CHAT_ANSWER,
  NO_MORE_JOKES,
} from "@/lib/demo-data/fixtures";
import type { DemoStorage } from "@/lib/demo-data/storage";
import { problem, problemOf } from "@/lib/mock-api/responses";

export type Run = {
  signal: AbortSignal;
  cancel: (reason: unknown) => void;
  end: () => void;
};

export type Chat = {
  storage: DemoStorage;
  // The run of the streamed answer: it ends with the stream, not the response.
  answering: Run | null;
  // Whether the answer that starts now is the one to fail. Asking takes
  // the failure.
  takeFailure: () => boolean;
  pieceMs: () => number;
  isOver: () => boolean;
};

// The next joke is counted from the jokes that are stored: an answer that
// was stopped or has failed is not stored, so it uses up none.
function answerTo(question: string, stored: ChatMessage[]): string {
  const asked = question.toLowerCase();
  if (asked.includes("joke")) {
    const told = stored.filter(
      ({ role, text }) => role === "assistant" && CHAT_JOKES.includes(text),
    ).length;
    return CHAT_JOKES.at(told) ?? NO_MORE_JOKES;
  }
  const found = CHAT_ANSWERS.find(({ about }) =>
    about.some((word) => asked.includes(word)),
  );
  return found?.text ?? DEFAULT_CHAT_ANSWER;
}

function piecesOf(text: string): string[] {
  return text.match(/(?:\S+\s*){1,3}/g) ?? [text];
}

function frame(event: ChatStreamEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

function streamAnswer(chat: Chat, question: ChatMessage, run: Run): Response {
  const text = answerTo(question.text, chat.storage.read().messages);
  const pieces = piecesOf(text);
  const fails = chat.takeFailure();
  const interval = chat.pieceMs();
  const encoder = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let timer: ReturnType<typeof setTimeout> | undefined;

      const send = (event: ChatStreamEvent) => {
        controller.enqueue(encoder.encode(frame(event)));
      };
      const stop = () => {
        clearTimeout(timer);
        run.signal.removeEventListener("abort", cut);
        if (chat.answering === run) chat.answering = null;
        run.end();
      };
      const cut = () => {
        stop();
        controller.error(run.signal.reason);
      };
      const finish = (event: ChatStreamEvent) => {
        send(event);
        controller.close();
        stop();
      };
      const storeAnswer = (): ChatMessage => {
        const state = chat.storage.read();
        const message: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          text,
          createdAt: new Date().toISOString(),
          inReplyTo: question.id,
        };
        chat.storage.write({
          ...state,
          messages: [...state.messages, message],
        });
        return message;
      };
      const next = (sent: number) => {
        timer = setTimeout(() => {
          try {
            if (chat.isOver()) return;
            if (fails && sent === 1) {
              finish({ type: "error", problem: problemOf("answer-failed") });
            } else if (sent < pieces.length) {
              send({ type: "delta", text: pieces[sent] ?? "" });
              next(sent + 1);
            } else {
              finish({ type: "done", message: storeAnswer() });
            }
          } catch (error) {
            stop();
            controller.error(error);
          }
        }, interval);
      };

      run.signal.addEventListener("abort", cut, { once: true });
      next(0);
      chat.answering = run;
    },
    cancel(reason) {
      run.cancel(reason);
    },
  });

  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

export function sendMessage(
  chat: Chat,
  { id, text }: ChatMessageInput,
  run: Run,
): Response {
  const state = chat.storage.read();
  if (state.messages.some((message) => message.id === id)) {
    return problem("message-exists");
  }
  if (chat.answering !== null) return problem("answer-in-progress");
  const message: ChatMessage = {
    id,
    role: "user",
    text,
    createdAt: new Date().toISOString(),
  };
  chat.storage.write({ ...state, messages: [...state.messages, message] });
  return streamAnswer(chat, message, run);
}

export function requestAnswer(
  chat: Chat,
  messageId: string,
  run: Run,
): Response {
  const { messages } = chat.storage.read();
  const question = messages.find(
    (message) => message.role === "user" && message.id === messageId,
  );
  if (question === undefined) return problem("message-not-found");
  if (messages.some((message) => message.inReplyTo === messageId)) {
    return problem("answer-exists");
  }
  if (chat.answering !== null) return problem("answer-in-progress");
  return streamAnswer(chat, question, run);
}
