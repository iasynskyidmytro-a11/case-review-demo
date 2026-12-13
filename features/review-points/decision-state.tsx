import type { ReactNode } from "react";
import type { DecisionOutcome } from "@/lib/api/client";

type State = "open" | DecisionOutcome;

const STATES: Record<State, { label: string; look: string; icon: ReactNode }> =
  {
    open: {
      label: "Open",
      look: "border-attention bg-attention-surface text-attention",
      icon: <circle cx="8" cy="8" r="5" />,
    },
    accepted: {
      label: "Accepted",
      look: "border-success bg-success-surface text-success",
      icon: <path d="m3.5 8.5 3 3 6-6.5" />,
    },
    rejected: {
      label: "Rejected",
      look: "border-error bg-error-surface text-error",
      icon: <path d="m4.5 4.5 7 7m0-7-7 7" />,
    },
  };

export function DecisionState({
  outcome,
}: {
  outcome: DecisionOutcome | undefined;
}) {
  const { label, look, icon } = STATES[outcome ?? "open"];

  return (
    <p
      className={`inline-flex min-w-[min(100%,7rem)] max-w-full items-center justify-center gap-1.5 rounded-full border px-2.5 py-0.5 text-sm font-semibold ${look}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="size-4 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {icon}
      </svg>
      <span className="relative -top-[0.07em]">
        <span className="sr-only">Status: </span>
        {label}
      </span>
    </p>
  );
}
