import { useId } from "react";
import type { Filter } from "@/features/review-points/shown-points";

const CHOICES: [Filter, string][] = [
  ["all", "All"],
  ["open", "Open"],
  ["decided", "Decided"],
];

export function ReviewFilter({
  filter,
  counts,
  onChange,
}: {
  filter: Filter;
  counts: Record<Filter, number>;
  onChange: (filter: Filter) => void;
}) {
  const name = useId();

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Show the review points</legend>
      <div className="flex flex-wrap gap-2">
        {CHOICES.map(([value, label]) => (
          <label
            key={value}
            className="relative inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-line-strong bg-surface px-3 py-1 text-sm font-semibold text-ink hover:bg-surface-muted has-checked:border-brand has-checked:bg-brand has-checked:text-on-brand forced-colors:has-checked:forced-color-adjust-none forced-colors:has-checked:border-[Highlight] forced-colors:has-checked:bg-[Highlight] forced-colors:has-checked:text-[HighlightText] forced-colors:has-checked:outline-[CanvasText] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand"
          >
            <input
              type="radio"
              name={name}
              value={value}
              checked={filter === value}
              onChange={() => {
                onChange(value);
              }}
              className="peer sr-only"
            />
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="mr-1.5 hidden size-3.5 fill-none stroke-2 stroke-current forced-colors:peer-checked:block"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m3.5 8.5 3 3 6-6.5" />
            </svg>
            <span>
              {label} <span className="font-normal">{counts[value]}</span>{" "}
              <span className="sr-only">
                {counts[value] === 1 ? "point" : "points"}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
