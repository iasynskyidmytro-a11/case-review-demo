import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorMessage } from "@/components/ui/error-message";
import { RejectForm } from "@/features/review-points/reject-form";
import type {
  DecisionChange,
  Save,
} from "@/features/review-points/use-decision";
import type { Decision } from "@/lib/api/client";

const HALF = "flex-1 @md:flex-none";

// The buttons go by the decision the API has, not by the one that is being
// saved: a button that was pressed stays in its place, inactive, while its
// save runs, and so keeps the focus.
export function DecisionActions({
  title,
  stored,
  saving,
  failed,
  onSave,
  onTryAgain,
  onDismiss,
}: {
  title: string;
  stored: Decision | null;
  saving: Save | undefined;
  failed: Save | undefined;
  onSave: (change: DecisionChange) => void;
  onTryAgain: () => void;
  onDismiss: () => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const reject = useRef<HTMLButtonElement>(null);
  const [returnsToReject, setReturnsToReject] = useState(0);
  const busy = saving !== undefined;

  useEffect(() => {
    if (returnsToReject > 0) reject.current?.focus();
  }, [returnsToReject]);

  function closeTheForm() {
    setRejecting(false);
    setReturnsToReject((count) => count + 1);
  }

  if (rejecting) {
    return (
      <RejectForm
        onReject={(input) => {
          closeTheForm();
          onSave(input);
        }}
        onCancel={closeTheForm}
      />
    );
  }

  return (
    <div className="mt-3 grid gap-3">
      {failed !== undefined || saving?.again ? (
        <div>
          {failed === undefined ? null : (
            <ErrorMessage>
              {failed.change === null
                ? `The decision on "${title}" was not undone.`
                : `The decision on "${title}" was not saved.`}
            </ErrorMessage>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="secondary" inactive={busy} onClick={onTryAgain}>
              Try again
            </Button>
            <Button variant="secondary" inactive={busy} onClick={onDismiss}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {stored === null ? (
          <>
            <Button
              className={HALF}
              inactive={busy}
              onClick={() => {
                onSave({ outcome: "accepted" });
              }}
            >
              Accept
            </Button>
            <Button
              ref={reject}
              variant="secondary"
              className={HALF}
              inactive={busy}
              onClick={() => {
                setRejecting(true);
              }}
            >
              Reject
            </Button>
          </>
        ) : (
          <Button
            variant="secondary"
            inactive={busy}
            onClick={() => {
              onSave(null);
            }}
          >
            Undo
          </Button>
        )}
        {busy ? (
          <p className="basis-full text-sm text-ink-secondary @md:basis-auto">
            Saving...
          </p>
        ) : null}
      </div>
    </div>
  );
}
