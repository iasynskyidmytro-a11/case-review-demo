"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorMessage } from "@/components/ui/error-message";
import { useFocusAfterRetry } from "@/components/ui/use-focus-after-retry";
import { useGreeting } from "@/features/chat/answer-prompts";
import { useChatSession } from "@/features/chat/chat-session";
import { Composer } from "@/features/chat/composer";
import { type ShownMessage, shownMessages } from "@/features/chat/exchanges";
import { MessageList } from "@/features/chat/message-list";
import { useDataEpoch } from "@/lib/api/data-epoch";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

const NOTICE = "px-5 py-4";

type Copy = {
  count: number;
  done: boolean;
  after: number | undefined;
  epoch: number;
};

export function Chat() {
  const {
    history,
    exchanges,
    sent,
    said,
    setDraft,
    tryAgain: askAgain,
  } = useChatSession();
  const { data, isError, isFetching, errorUpdateCount, refetch } = history;
  const { target, tryAgain } = useFocusAfterRetry(refetch);
  const greeting = useGreeting();
  // An answer that ended while the chat was not in the page is not said
  // when the chat comes back.
  const [heard] = useState(said?.run);
  const [copy, setCopy] = useState<Copy | null>(null);
  const epoch = useDataEpoch();
  // Dropped for good when the chat has something newer to say, and when the
  // data was replaced: a copy that ends after a reset is of the old data.
  if (copy !== null && (copy.after !== said?.run || copy.epoch !== epoch)) {
    setCopy(null);
  }
  const field = useRef<HTMLTextAreaElement>(null);

  if (data === undefined) {
    return (
      <div className={NOTICE}>
        <p role="status" className="text-ink-secondary">
          {isFetching ? "Loading the chat..." : ""}
        </p>
        {isError ? (
          <ErrorMessage>The chat could not be loaded.</ErrorMessage>
        ) : null}
        {/* Kept while the history is asked for again: a button that goes
            away takes the focus with it. The library counts a failure as an
            error only until the next request starts. */}
        {errorUpdateCount > 0 ? (
          <Button
            variant="secondary"
            inactive={isFetching}
            onClick={tryAgain}
            className="mt-3"
          >
            Try again
          </Button>
        ) : null}
      </div>
    );
  }

  if (data === null) {
    return (
      <div className={NOTICE}>
        <ErrorMessage ref={target} tabIndex={-1} className={FOCUS_RING}>
          The chat of this case was not found.
        </ErrorMessage>
      </div>
    );
  }

  const told = shownMessages(data, exchanges);
  const messages: ShownMessage[] =
    greeting === undefined
      ? told
      : [{ key: "greeting", role: "assistant", text: greeting }, ...told];
  const toSay = said !== null && said.run !== heard ? said : null;

  return (
    <div className="flex flex-[1_0_auto] flex-col">
      {/* Said once, when the answer has ended: the text that grows in the
          list is not a live region. The last thing that happened is the one
          said, an answer or a copy, each in an element of its own, so that
          the same words are said again. A copy that failed has its own
          alert, and here it only keeps the answer before it unsaid. */}
      <p role="status" className="sr-only">
        {copy !== null ? (
          copy.done ? (
            <span key={`copy-${String(copy.count)}`}>Copied.</span>
          ) : null
        ) : toSay === null ? null : (
          <span key={toSay.run}>{toSay.text}</span>
        )}
      </p>
      {messages.length === 0 ? (
        <div className="flex min-h-32 flex-[1_0_auto] px-5 py-4">
          <p
            ref={target}
            tabIndex={-1}
            className={`m-auto flex max-w-64 flex-col items-center gap-1.5 rounded-sm text-center text-ink-secondary ${FOCUS_RING}`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-7 fill-none stroke-[1.5] stroke-ink-muted"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 5.5h16v10.5H9.5L5.5 19.5V16H4z" />
              <path d="M8 9.5h8M8 12.5h5" />
            </svg>
            <span>No messages yet.</span>
            <span>Ask a question about this case.</span>
          </p>
        </div>
      ) : (
        <MessageList
          // Made anew when the data was replaced: what a message shows of a
          // copy goes with the old data.
          key={epoch}
          messages={messages}
          sent={sent}
          listRef={target}
          onTryAgain={(question) => {
            askAgain(question);
            field.current?.focus();
          }}
          onPick={(prompt) => {
            setDraft(prompt);
            field.current?.focus();
          }}
          onCopied={(done) => {
            setCopy((last) => ({
              count: (last?.count ?? 0) + 1,
              done,
              after: said?.run,
              epoch,
            }));
          }}
        />
      )}
      <Composer fieldRef={field} />
    </div>
  );
}
