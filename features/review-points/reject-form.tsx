import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { DecisionInput } from "@/lib/api/client";

const NOTE_MAX = 500;

export function RejectForm({
  onReject,
  onCancel,
}: {
  onReject: (input: DecisionInput) => void;
  onCancel: () => void;
}) {
  const [note, setNote] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  useEffect(() => {
    field.current?.focus();
  }, []);

  function cancelOnEscape(event: KeyboardEvent) {
    if (event.key === "Escape") onCancel();
  }

  function reject() {
    const text = note.trim();
    onReject(
      text === ""
        ? { outcome: "rejected" }
        : { outcome: "rejected", note: text },
    );
  }

  return (
    <fieldset className="mt-3 min-w-0">
      <legend className="sr-only">Reject the suggested next step</legend>
      <label htmlFor={`${id}-note`} className="text-sm text-ink-secondary">
        Note (optional)
      </label>
      <textarea
        ref={field}
        id={`${id}-note`}
        value={note}
        rows={3}
        aria-describedby={`${id}-count`}
        // The API counts characters, and the `maxlength` of the browser
        // counts an emoji as two.
        onChange={(event) => {
          setNote(Array.from(event.target.value).slice(0, NOTE_MAX).join(""));
        }}
        onKeyDown={cancelOnEscape}
        className="mt-1 block w-full rounded-lg border border-line-field bg-surface px-3 py-2 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      />
      <p id={`${id}-count`} className="mt-1 text-sm text-ink-secondary">
        {Array.from(note).length} of {NOTE_MAX} characters
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          className="flex-1 @md:flex-none"
          onClick={reject}
          onKeyDown={cancelOnEscape}
        >
          Reject
        </Button>
        <Button
          variant="secondary"
          className="flex-1 @md:flex-none"
          onClick={onCancel}
          onKeyDown={cancelOnEscape}
        >
          Cancel
        </Button>
      </div>
    </fieldset>
  );
}
