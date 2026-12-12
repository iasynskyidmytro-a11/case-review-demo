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
            className="relative inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-line-strong bg-surface px-3 py-1 text-sm font-medium text-ink hover:bg-surface-muted has-checked:border-brand has-checked:bg-brand has-checked:text-on-brand has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand"
          >
            <input
              type="radio"
              name={name}
              value={value}
              checked={filter === value}
              onChange={() => {
                onChange(value);
              }}
              className="sr-only"
            />
            <span>
              {label} <span className="font-normal">{counts[value]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
