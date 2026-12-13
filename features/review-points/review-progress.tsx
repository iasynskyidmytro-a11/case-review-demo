"use client";

import { usePointsAsShown } from "@/features/review-points/shown-points";
import { useReviewPoints } from "@/features/review-points/use-review-points";

export function ReviewProgress({ caseId }: { caseId: string }) {
  const { data } = useReviewPoints(caseId);
  const points = usePointsAsShown(caseId, data ?? []);
  if (points.length === 0) return null;

  const decided = points.filter(({ open }) => !open).length;

  return (
    <div className="w-56 max-w-full">
      <p className="text-sm font-semibold text-ink">
        {decided} of {points.length} decided
      </p>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-accent-soft">
        <div
          className="h-full rounded-full bg-brand"
          style={{ width: `${String((decided / points.length) * 100)}%` }}
        />
      </div>
    </div>
  );
}
