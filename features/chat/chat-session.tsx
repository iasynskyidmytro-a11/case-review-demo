"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  type AnswerEnd,
  type Exchange,
  exchangesAfter,
} from "@/features/chat/exchanges";
import { readAnswerAgain, readFirstAnswer } from "@/features/chat/read-answer";
import {
  chatHistoryKey,
  useChatHistory,
} from "@/features/chat/use-chat-history";
import type { ChatMessage, ChatMessageInput } from "@/lib/api/client";
import { useDataEpoch } from "@/lib/api/data-epoch";
import { useApiClient } from "@/lib/api/provider";

type ChatSessionValue = {
  history: Pick<
    ReturnType<typeof useChatHistory>,
    "data" | "isError" | "isFetching" | "errorUpdateCount" | "refetch"
  >;
  exchanges: Exchange[];
  draft: string;
  setDraft: (text: string) => void;
  running: boolean;
  sent: number;
  // What assistive technology is told of the last answer that ended, with
  // the mark of its request.
  said: { run: number; text: string } | null;
  send: () => void;
  stop: () => void;
  tryAgain: (question: ChatMessageInput) => void;
};

const Session = createContext<ChatSessionValue | null>(null);

const NO_MESSAGES: ChatMessage[] = [];

// The chat is taken out of the page when its panel closes and when the
// width crosses 1024 px. What has to outlive that is kept here, above both
// places of the chat.
export function ChatSession({
  caseId,
  children,
}: {
  caseId: string;
  children: ReactNode;
}) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const { data, isError, isFetching, errorUpdateCount, refetch } =
    useChatHistory(caseId);
  // Counted by the library, and not the time of the last answer: two
  // answers can come in one millisecond.
  const answers =
    queryClient.getQueryState(chatHistoryKey(caseId))?.dataUpdateCount ?? 0;
  const [exchanges, change] = useReducer(exchangesAfter, []);
  const [draft, setDraft] = useState("");
  const [sent, setSent] = useState(0);
  const [said, setSaid] = useState<ChatSessionValue["said"]>(null);
  const [reconciled, setReconciled] = useState(data);
  const epoch = useDataEpoch();
  const [started, setStarted] = useState(epoch);
  const [replacedAt, setReplacedAt] = useState<number | null>(null);
  const runs = useRef(0);
  const request = useRef<AbortController | null>(null);

  // The data behind the API was replaced as a whole: the chat starts again
  // where it stands. A key around it would make the whole page anew.
  if (epoch !== started) {
    setStarted(epoch);
    setReplacedAt(answers);
    change({ type: "reset" });
    setDraft("");
    setSaid(null);
  }

  if (data !== reconciled) {
    setReconciled(data);
    change({ type: "history", messages: data ?? [] });
  }

  // The history the page holds is of the data that was replaced until it is
  // read again. Shown, its last question would offer "Try again", which
  // sends that question into the new data.
  const isOfReplacedData = replacedAt !== null && answers === replacedAt;

  // The chat asks for its history itself when it starts again: after a reset
  // that could not be done nobody else does, and the messages are still
  // there.
  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
      void queryClient.invalidateQueries({ queryKey: chatHistoryKey(caseId) });
    },
    [epoch, queryClient, caseId],
  );

  // The API says that it holds a whole answer: the page reads it from the
  // history. A history that cannot be read leaves the answer failed. The
  // request for the history is not this one's to cancel, so "Stop" ends the
  // wait for it and lets the request go on.
  async function storedAnswer(
    question: ChatMessageInput,
    signal: AbortSignal,
  ): Promise<AnswerEnd> {
    if (signal.aborted) return { state: "stopped" };
    const stopped = new Promise<null>((resolve) => {
      signal.addEventListener(
        "abort",
        () => {
          resolve(null);
        },
        { once: true },
      );
    });
    const read = await Promise.race([refetch(), stopped]);
    if (read === null) return { state: "stopped" };
    const stored =
      read.status === "success"
        ? read.data?.find(({ inReplyTo }) => inReplyTo === question.id)
        : undefined;
    return stored === undefined
      ? { state: "failed" }
      : { state: "done", text: stored.text };
  }

  async function answer(question: ChatMessageInput, again: boolean) {
    runs.current += 1;
    const run = runs.current;
    const own = new AbortController();
    request.current = own;
    change({ type: "asked", question, run });

    const reading = {
      api,
      caseId,
      question,
      signal: own.signal,
      onPiece: (text: string) => {
        change({ type: "piece", run, text });
      },
    };
    const read = await (again
      ? readAnswerAgain(reading)
      : readFirstAnswer(reading));
    const end =
      read.state === "exists" ? await storedAnswer(question, own.signal) : read;

    // A chat that has started again has let go of this request.
    if (request.current !== own) return;
    request.current = null;
    change({ type: "ended", run, end });
    if (end.state === "done") {
      setSaid({ run, text: `Assistant: ${end.text}` });
    }
    if (end.state === "stopped") setSaid({ run, text: "Answer stopped." });
    if (end.state !== "cancelled" && read.state !== "exists") {
      void queryClient.invalidateQueries({ queryKey: chatHistoryKey(caseId) });
    }
  }

  function send() {
    const text = draft.trim();
    // The ref and not the state: a second press can come before the page
    // has heard of the first.
    if (text === "" || request.current !== null) return;
    setDraft("");
    setSent((count) => count + 1);
    void answer({ id: crypto.randomUUID(), text }, false);
  }

  function tryAgain(question: ChatMessageInput) {
    if (request.current !== null) return;
    void answer(question, true);
  }

  return (
    <Session
      value={{
        history: {
          data: isOfReplacedData && data ? NO_MESSAGES : data,
          isError,
          isFetching,
          errorUpdateCount,
          refetch,
        },
        exchanges,
        draft,
        setDraft,
        running: exchanges.some(({ state }) => state === "running"),
        sent,
        said,
        send,
        stop: () => request.current?.abort(),
        tryAgain,
      }}
    >
      {children}
    </Session>
  );
}

export function useChatSession(): ChatSessionValue {
  const session = useContext(Session);
  if (session === null) {
    throw new Error("useChatSession needs a ChatSession above it.");
  }
  return session;
}
