import { Fragment, useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorMessage } from "@/components/ui/error-message";
import {
  linesOf,
  partsOf,
  useAnswerPrompts,
  useAnswerSpeakers,
} from "@/features/chat/answer-prompts";
import { CopyButton } from "@/features/chat/copy-button";
import type { ShownMessage } from "@/features/chat/exchanges";
import type { ChatMessageInput } from "@/lib/api/client";

const WHO = { user: "You", assistant: "Assistant" };

const SIDE = {
  user: "flex flex-col items-end",
  assistant: "grid grid-cols-[fit-content(88%)_minmax(0,1fr)]",
};

const BUBBLE = {
  user: "max-w-[88%] rounded-br-sm bg-accent-soft",
  assistant: "col-start-1 rounded-bl-sm border border-line-strong",
};

const WHO_SAYS = "text-sm font-semibold text-ink-secondary";

const NOTE = "text-sm text-ink-secondary";

const PROMPT =
  "cursor-pointer whitespace-pre-wrap rounded-md border border-line-strong bg-surface-muted px-1.5 font-semibold text-brand leading-[1.375rem] hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

const PROMPT_HINT = "Puts this phrase into the message field.";

const TEXT = "wrap-anywhere whitespace-pre-wrap rounded-xl px-3 py-2";

const COPY_FAILED = "Couldn't copy. Try again.";

const AT_THE_END_PX = 4;

function canBeCopied({ role, text, state }: ShownMessage): boolean {
  return role === "assistant" && text !== "" && state !== "running";
}

function AnswerState({
  state,
  onTryAgain,
}: {
  state: NonNullable<ShownMessage["state"]>;
  onTryAgain: (() => void) | undefined;
}) {
  if (state === "running")
    return <p className={`col-span-2 mt-1.5 ${NOTE}`}>Answering...</p>;

  return (
    <div className="col-span-2 mt-1.5 flex w-full flex-wrap items-center gap-2.5">
      {state === "stopped" ? (
        <p className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface-muted px-2 py-0.5 font-semibold text-ink-secondary text-sm">
          <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3">
            <rect
              x="1"
              y="1"
              width="10"
              height="10"
              rx="2"
              fill="currentColor"
            />
          </svg>
          Stopped
        </p>
      ) : null}
      {state === "failed" ? (
        <ErrorMessage className="min-w-0 flex-[1_1_12.5rem]">
          The answer was not completed.
        </ErrorMessage>
      ) : null}
      {state === "unanswered" ? (
        <p className={NOTE}>This question has no answer yet.</p>
      ) : null}
      {onTryAgain === undefined ? null : (
        <Button variant="secondary" onClick={onTryAgain}>
          Try again
        </Button>
      )}
    </div>
  );
}

// The line breaks and the space after a name are white space, which a grid
// does not draw. They are there so that the text stays as it was sent.
function Answer({
  text,
  whole,
  promptHintId,
  onPick,
}: {
  text: string;
  whole: boolean;
  promptHintId: string;
  onPick: (prompt: string) => void;
}) {
  const promptsOf = useAnswerPrompts();
  const speakers = useAnswerSpeakers()(text);

  if (speakers.length > 0) {
    return (
      <p
        className={`${TEXT} ${BUBBLE.assistant} grid grid-cols-[auto_minmax(0,1fr)] gap-x-2`}
      >
        {linesOf(text, speakers).map((line, index) => (
          <Fragment key={index}>
            {index === 0 ? null : "\n"}
            {line.speaker === undefined ? (
              <span className="col-span-2 min-h-[1lh]">{line.text}</span>
            ) : (
              <>
                <b className="font-semibold">{line.speaker}:</b>{" "}
                <span>{line.text}</span>
              </>
            )}
          </Fragment>
        ))}
      </p>
    );
  }

  return (
    <p className={`${TEXT} ${BUBBLE.assistant}`}>
      {whole
        ? partsOf(text, promptsOf(text)).map((part, index) =>
            part.prompt ? (
              // A browser may break a line between a button and the text
              // after it, also before a comma. Inside this piece it may not.
              <span key={index} className="whitespace-nowrap">
                <button
                  type="button"
                  aria-describedby={promptHintId}
                  onClick={() => {
                    onPick(part.text);
                  }}
                  className={PROMPT}
                >
                  {part.text}
                </button>
                {part.mark}
              </span>
            ) : (
              part.text
            ),
          )
        : text}
    </p>
  );
}

export function MessageList({
  messages,
  sent,
  listRef,
  onTryAgain,
  onPick,
  onCopied,
}: {
  messages: ShownMessage[];
  sent: number;
  listRef: (list: HTMLOListElement | null) => void;
  onTryAgain: (question: ChatMessageInput) => void;
  onPick: (prompt: string) => void;
  onCopied: (copied: boolean) => void;
}) {
  const list = useRef<HTMLOListElement | null>(null);
  const promptHintId = useId();
  const [failedCopy, setFailedCopy] = useState<{
    of: string;
    count: number;
  } | null>(null);
  // A failure belongs to the answer as it stood: it is not shown again when
  // that answer has been asked for anew, and it goes with its answer.
  if (
    failedCopy !== null &&
    !messages.some(
      (message) => message.key === failedCopy.of && canBeCopied(message),
    )
  ) {
    setFailedCopy(null);
  }
  const atTheEnd = useRef(true);
  const followed = useRef(sent);

  // The list goes to its end when the user sends a message, and follows what
  // is added only while the user is at the end: a reader is not moved.
  useLayoutEffect(() => {
    const element = list.current;
    if (element === null) return;
    if (followed.current !== sent) {
      followed.current = sent;
      atTheEnd.current = true;
    }
    if (atTheEnd.current) element.scrollTop = element.scrollHeight;
  });

  return (
    <>
      <p id={promptHintId} hidden>
        {PROMPT_HINT}
      </p>
      <ol
        ref={(element) => {
          list.current = element;
          listRef(element);
        }}
        aria-label="Messages"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a list that scrolls has to be reachable with the keyboard, and Safari does not make it so by itself.
        tabIndex={0}
        onScroll={({ currentTarget }) => {
          atTheEnd.current =
            currentTarget.scrollHeight -
              currentTarget.scrollTop -
              currentTarget.clientHeight <=
            AT_THE_END_PX;
        }}
        className="flex min-h-32 flex-[1_1_0px] flex-col gap-3 overflow-y-auto px-5 py-4 [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
      >
        {messages.map((message) => {
          const { key, role, text, state, retry } = message;
          const canCopy = canBeCopied(message);
          return (
            <li key={key} className={`gap-0.5 ${SIDE[role]}`}>
              {role === "user" ? (
                <p className={WHO_SAYS}>{WHO.user}</p>
              ) : (
                <>
                  <div className="col-start-1 flex min-h-7 items-center justify-between gap-2">
                    <p className={WHO_SAYS}>{WHO.assistant}</p>
                    {canCopy ? (
                      <CopyButton
                        text={text}
                        onResult={(copied) => {
                          setFailedCopy((last) =>
                            copied
                              ? null
                              : { of: key, count: (last?.count ?? 0) + 1 },
                          );
                          onCopied(copied);
                        }}
                      />
                    ) : null}
                  </div>
                  {/* A new element for every failure: an alert that stays in
                  the page is not said again. */}
                  {failedCopy?.of === key ? (
                    <ErrorMessage
                      key={failedCopy.count}
                      className="col-span-2 my-1 justify-self-start"
                    >
                      {COPY_FAILED}
                    </ErrorMessage>
                  ) : null}
                </>
              )}
              {text === "" ? null : role === "user" ? (
                <p className={`${TEXT} ${BUBBLE.user}`}>{text}</p>
              ) : (
                <Answer
                  text={text}
                  whole={state === undefined}
                  promptHintId={promptHintId}
                  onPick={onPick}
                />
              )}
              {state === undefined ? null : (
                <AnswerState
                  state={state}
                  onTryAgain={
                    retry === undefined
                      ? undefined
                      : () => {
                          onTryAgain(retry);
                        }
                  }
                />
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
