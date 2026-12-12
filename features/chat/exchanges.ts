import type { ChatMessage, ChatMessageInput, ChatRole } from "@/lib/api/client";

// A question of this page with what is known of its answer. It fills in
// what the history of the API does not hold yet.
export type Exchange = {
  question: ChatMessageInput;
  text: string;
  state: "running" | "done" | "stopped" | "failed";
  // The mark of the request for the answer: an event of another request
  // changes nothing.
  run: number;
  held: boolean;
};

export type AnswerEnd =
  | { state: "done"; text: string }
  | { state: "stopped" | "failed" | "cancelled" };

export type Change =
  | { type: "asked"; question: ChatMessageInput; run: number }
  | { type: "piece"; run: number; text: string }
  | { type: "ended"; run: number; end: AnswerEnd }
  | { type: "history"; messages: ChatMessage[] }
  | { type: "reset" };

export type ShownMessage = {
  key: string;
  role: ChatRole;
  text: string;
  // Of an answer that is not whole. `unanswered` is a question the history
  // holds with no answer, of which the page knows nothing more.
  state?: "running" | "stopped" | "failed" | "unanswered";
  // The question of an answer that can be asked for again.
  retry?: ChatMessageInput;
};

function isRunning(exchange: Exchange, run: number): boolean {
  return exchange.run === run && exchange.state === "running";
}

export function exchangesAfter(
  exchanges: Exchange[],
  change: Change,
): Exchange[] {
  switch (change.type) {
    case "asked": {
      const { question, run } = change;
      const running = { text: "", state: "running", run } as const;
      // Asked again: the new answer takes the place of the part that came.
      return exchanges.some((exchange) => exchange.question.id === question.id)
        ? exchanges.map((exchange) =>
            exchange.question.id === question.id
              ? { ...exchange, ...running }
              : exchange,
          )
        : [...exchanges, { question, held: false, ...running }];
    }
    case "piece":
      return exchanges.map((exchange) =>
        isRunning(exchange, change.run)
          ? { ...exchange, text: exchange.text + change.text }
          : exchange,
      );
    case "ended": {
      const { end, run } = change;
      // Cancelled by a reset or by the end of the session: the data the
      // exchange belonged to is gone.
      if (end.state === "cancelled") {
        return exchanges.filter((exchange) => !isRunning(exchange, run));
      }
      const { state } = end;
      const whole = end.state === "done" ? end.text : undefined;
      return exchanges.map((exchange) =>
        isRunning(exchange, run)
          ? { ...exchange, state, text: whole ?? exchange.text }
          : exchange,
      );
    }
    case "reset":
      return [];
    case "history": {
      const stored = new Set(change.messages.map(({ id }) => id));
      return exchanges
        .filter(({ held, question }) => !held || stored.has(question.id))
        .map((exchange) =>
          exchange.held || !stored.has(exchange.question.id)
            ? exchange
            : { ...exchange, held: true },
        );
    }
  }
}

function answerKey(questionId: string): string {
  return `${questionId}/answer`;
}

function stored({ id, role, text, inReplyTo }: ChatMessage): ShownMessage {
  return {
    key: inReplyTo === undefined ? id : answerKey(inReplyTo),
    role,
    text,
  };
}

// The history first, then the exchanges of the page in their own order.
// What the history holds of an exchange is shown from the history. The last
// question can be asked again when it has no answer and none is running.
export function shownMessages(
  history: ChatMessage[],
  exchanges: Exchange[],
): ShownMessage[] {
  const own = new Set(exchanges.map(({ question }) => question.id));
  const questions = new Map(history.map((message) => [message.id, message]));
  const answers = new Map(
    history.flatMap((message) =>
      message.inReplyTo === undefined
        ? []
        : [[message.inReplyTo, message] as const],
    ),
  );
  const earlier = history.filter(
    ({ id, inReplyTo }) =>
      !own.has(id) && (inReplyTo === undefined || !own.has(inReplyTo)),
  );

  const shown: ShownMessage[] = [
    ...earlier.map(stored),
    ...exchanges.flatMap(({ question, text, state }): ShownMessage[] => {
      const asked: ShownMessage = {
        key: question.id,
        role: "user",
        text: questions.get(question.id)?.text ?? question.text,
      };
      const answer = answers.get(question.id);
      if (answer !== undefined) return [asked, stored(answer)];
      const key = answerKey(question.id);
      return [
        asked,
        state === "done"
          ? { key, role: "assistant", text }
          : { key, role: "assistant", text, state },
      ];
    }),
  ];

  const last = shown.at(-1);
  if (last?.role === "user") {
    shown.push({
      key: answerKey(last.key),
      role: "assistant",
      text: "",
      state: "unanswered",
    });
  }
  const question = shown.at(-2);
  const answer = shown.at(-1);
  if (
    question?.role === "user" &&
    answer?.state !== undefined &&
    answer.state !== "running"
  ) {
    answer.retry = { id: question.key, text: question.text };
  }
  return shown;
}
