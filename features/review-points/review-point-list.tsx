import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { InPaneHeader } from "@/components/ui/pane-header";
import { ReviewFilter } from "@/features/review-points/review-filter";
import { ReviewPointCard } from "@/features/review-points/review-point-card";
import {
  type Filter,
  isShownBy,
  pointsAsShown,
  usePointsAsShown,
} from "@/features/review-points/shown-points";
import { FOCUS_RING, PANEL } from "@/features/review-points/styles";
import type { DecisionChange } from "@/features/review-points/use-decision";
import { useLoadedReviewPoints } from "@/features/review-points/use-review-points";
import type { ReviewPoint } from "@/lib/api/client";
import { useDataEpoch } from "@/lib/api/data-epoch";

const SAVED = {
  accepted: "Accepted",
  rejected: "Rejected",
  open: "Open again",
};

const NOTHING: Record<Exclude<Filter, "all">, string> = {
  open: "No open points. Every point is decided.",
  decided: "No decided points yet.",
};

// The points are read here and not handed down: a part of the page that is
// drawn again by itself would hold the points of an earlier drawing beside
// the saves of this one, and show a point as open between its save and its
// answer.
export function ReviewPointList({
  caseId,
  firstHeadingRef,
}: {
  caseId: string;
  firstHeadingRef: (heading: HTMLHeadingElement | null) => void;
}) {
  const queryClient = useQueryClient();
  const points = useLoadedReviewPoints(caseId);
  const headings = useRef<Map<string, HTMLHeadingElement>>(null);
  const nothing = useRef<HTMLParagraphElement>(null);
  const [saved, setSaved] = useState({ count: 0, text: "" });
  const [filter, setFilter] = useState<Filter>("all");
  const epoch = useDataEpoch();

  const open = usePointsAsShown(caseId, points).filter(
    (point) => point.open,
  ).length;
  const counts = { all: points.length, open, decided: points.length - open };

  function focusFrom(pointId: string, toNextOpen: boolean) {
    const shown = pointsAsShown(queryClient, caseId);
    const index = shown.findIndex(({ id }) => id === pointId);
    if (index === -1) return;
    const others = [...shown.slice(index + 1), ...shown.slice(0, index)];
    const nextOpen =
      toNextOpen && isShownBy(filter, true)
        ? others.find((point) => point.open)
        : undefined;
    const next =
      nextOpen ??
      (isShownBy(filter, shown[index].open)
        ? shown[index]
        : others.find((point) => isShownBy(filter, point.open)));

    if (next === undefined) nothing.current?.focus();
    else headings.current?.get(next.id)?.focus();
  }

  function onSaved(
    point: ReviewPoint,
    change: DecisionChange,
    hadFocus: boolean,
  ) {
    const shown = pointsAsShown(queryClient, caseId);
    const decided = shown.filter(({ open: isOpen }) => !isOpen).length;
    setSaved(({ count }) => ({
      count: count + 1,
      text: `${SAVED[change?.outcome ?? "open"]}: ${point.title}. ${String(decided)} of ${String(shown.length)} decided.`,
    }));
    if (hadFocus) focusFrom(point.id, change !== null);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* A new element each time, so that the same words are said again. */}
      <p role="status" className="sr-only">
        <span key={saved.count}>{saved.text}</span>
      </p>
      <InPaneHeader>
        <ReviewFilter filter={filter} counts={counts} onChange={setFilter} />
      </InPaneHeader>
      <ul className="flex flex-col gap-4 [&:not(:has(>li:not([hidden])))]:hidden">
        {points.map((point, index) => (
          <ReviewPointCard
            // The epoch starts a card again when the data was replaced as a
            // whole.
            key={`${String(epoch)} ${point.id}`}
            caseId={caseId}
            point={point}
            filter={filter}
            headingRef={(heading) => {
              headings.current ??= new Map();
              if (heading === null) headings.current.delete(point.id);
              else headings.current.set(point.id, heading);
              if (index === 0) firstHeadingRef(heading);
            }}
            onSaved={(change, hadFocus) => {
              onSaved(point, change, hadFocus);
            }}
            onDismissed={() => {
              focusFrom(point.id, false);
            }}
          />
        ))}
      </ul>
      {filter !== "all" && counts[filter] === 0 ? (
        <div className={PANEL}>
          <p
            ref={nothing}
            tabIndex={-1}
            className={`rounded-sm text-ink-secondary ${FOCUS_RING}`}
          >
            {NOTHING[filter]}
          </p>
        </div>
      ) : null}
    </div>
  );
}
