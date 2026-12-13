import { type KeyboardEvent, type RefObject, useId } from "react";
import { Button } from "@/components/ui/button";
import { useChatSession } from "@/features/chat/chat-session";

const TEXT_MAX = 2000;

export function Composer({
  fieldRef,
}: {
  fieldRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const { draft, setDraft, running, send, stop } = useChatSession();
  const id = useId();

  function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- Safari ends a composition before the Enter that confirmed it, and marks that Enter with this code only.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    send();
  }

  return (
    <div className="flex flex-none flex-col gap-1.5 border-line-strong border-t px-5 pt-3 pb-4">
      <label htmlFor={id} className="font-semibold text-ink-secondary text-sm">
        Message
      </label>
      <textarea
        ref={fieldRef}
        id={id}
        rows={1}
        value={draft}
        aria-describedby={`${id}-hint`}
        // The API counts characters, and the `maxlength` of the browser
        // counts an emoji as two.
        onChange={(event) => {
          setDraft(Array.from(event.target.value).slice(0, TEXT_MAX).join(""));
        }}
        onKeyDown={sendOnEnter}
        className="field-sizing-content block max-h-[calc(10rem+2px)] w-full resize-none rounded-lg border border-line-field bg-surface px-3 py-2 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      />
      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <p id={`${id}-hint`} className="text-ink-secondary text-sm">
          Enter sends. Shift+Enter starts a new line.
        </p>
        <Button
          variant={running ? "secondary" : "primary"}
          inactive={!running && draft.trim() === ""}
          onClick={running ? stop : send}
          className="ml-auto shrink-0"
        >
          {running ? "Stop" : "Send"}
        </Button>
      </div>
    </div>
  );
}
