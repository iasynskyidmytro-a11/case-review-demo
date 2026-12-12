"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ErrorMessage } from "@/components/ui/error-message";
import { useFocusAfterRetry } from "@/components/ui/use-focus-after-retry";
import { useCase } from "@/features/case/use-case";

export function CaseHeader({
  caseId,
  progress,
}: {
  caseId: string;
  progress?: ReactNode;
}) {
  const { data, isError, isFetching, errorUpdateCount, refetch } =
    useCase(caseId);
  const { target: heading, tryAgain } = useFocusAfterRetry(refetch);

  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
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
              <ErrorMessage className="mt-2">
                The case could not be loaded.
              </ErrorMessage>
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
          <ErrorMessage className="mt-2">This case was not found.</ErrorMessage>
        ) : null}
        {data ? (
          <p className="mt-1 text-sm text-ink-secondary">
            Financial year {data.financialYear}: 1 July {data.financialYear - 1}{" "}
            to 30 June {data.financialYear}
          </p>
        ) : null}
      </div>
      {progress}
    </div>
  );
}
