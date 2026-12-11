"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useCase } from "@/features/case/use-case";

const MESSAGE =
  "mt-2 rounded-lg border border-error bg-error-surface px-3 py-2 text-error";

export function CaseHeader({ caseId }: { caseId: string }) {
  const { data, isError, isFetching, errorUpdateCount, refetch } =
    useCase(caseId);
  const heading = useRef<HTMLHeadingElement>(null);
  const [answersToTryAgain, setAnswersToTryAgain] = useState(0);

  // "Try again" goes away when its answer comes, and the focus would be lost
  // with it. Only an answer to that button moves the focus: a request the
  // page repeats by itself does not. The focus is not taken from another
  // control, and the page is not scrolled to the heading.
  useEffect(() => {
    if (answersToTryAgain > 0 && document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true });
    }
  }, [answersToTryAgain]);

  function tryAgain() {
    void refetch().then((result) => {
      if (result.data !== undefined) setAnswersToTryAgain((count) => count + 1);
    });
  }

  return (
    <div className="min-w-0">
      <h1
        ref={heading}
        tabIndex={-1}
        className="break-words rounded-sm text-2xl font-semibold tracking-tight text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        {data?.clientName ?? "Case"}
      </h1>
      {data === undefined ? (
        <>
          <p role="status" className="mt-1 text-sm text-ink-secondary">
            {isFetching ? "Loading the case..." : ""}
          </p>
          {isError ? (
            <p role="alert" className={MESSAGE}>
              The case could not be loaded.
            </p>
          ) : null}
          {/* Kept while the case is asked for again: a button that goes away
              takes the focus with it. The library counts a failure as an
              error only until the next request starts. */}
          {errorUpdateCount > 0 ? (
            <Button
              variant="secondary"
              inactive={isFetching}
              onClick={tryAgain}
              className="mt-2"
            >
              Try again
            </Button>
          ) : null}
        </>
      ) : null}
      {data === null ? (
        <p role="alert" className={MESSAGE}>
          This case was not found.
        </p>
      ) : null}
      {data ? (
        <p className="mt-1 text-sm text-ink-secondary">
          Financial year {data.financialYear}: 1 July {data.financialYear - 1}{" "}
          to 30 June {data.financialYear}
        </p>
      ) : null}
    </div>
  );
}
