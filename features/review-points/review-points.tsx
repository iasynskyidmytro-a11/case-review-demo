"use client";

import { Button } from "@/components/ui/button";
import { ErrorMessage } from "@/components/ui/error-message";
import { useFocusAfterRetry } from "@/components/ui/use-focus-after-retry";
import { ReviewPointList } from "@/features/review-points/review-point-list";
import { FOCUS_RING, PANEL } from "@/features/review-points/styles";
import { useReviewPoints } from "@/features/review-points/use-review-points";

export function ReviewPoints({ caseId }: { caseId: string }) {
  const { data, isError, isFetching, errorUpdateCount, refetch } =
    useReviewPoints(caseId);
  const { target, tryAgain } = useFocusAfterRetry(refetch);

  if (data === undefined) {
    return (
      <div className={PANEL}>
        <p role="status" className="text-ink-secondary">
          {isFetching ? "Loading the review points..." : ""}
        </p>
        {isError ? (
          <ErrorMessage>The review points could not be loaded.</ErrorMessage>
        ) : null}
        {/* Kept while the list is asked for again: a button that goes away
            takes the focus with it. The library counts a failure as an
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
      <div className={PANEL}>
        <ErrorMessage ref={target} tabIndex={-1} className={FOCUS_RING}>
          The review points of this case were not found.
        </ErrorMessage>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className={PANEL}>
        <p
          ref={target}
          tabIndex={-1}
          className={`rounded-sm text-ink-secondary ${FOCUS_RING}`}
        >
          This case has no review points.
        </p>
      </div>
    );
  }

  return <ReviewPointList caseId={caseId} firstHeadingRef={target} />;
}
