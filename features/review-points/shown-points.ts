import { type QueryClient, useMutationState } from "@tanstack/react-query";
import { type Save, savesKey } from "@/features/review-points/use-decision";
import { reviewPointsKey } from "@/features/review-points/use-review-points";
import type { ReviewPoint } from "@/lib/api/client";

export type Filter = "all" | "open" | "decided";

// A point as the page shows it: what the API last said, with the save that
// is still running laid over it.
export type ShownPoint = { id: string; open: boolean };

export function isShownBy(filter: Filter, open: boolean): boolean {
  return filter === "all" || (filter === "open") === open;
}

function asShown(points: ReviewPoint[], running: Save[]): ShownPoint[] {
  const changes = new Map(
    running.map(({ pointId, change }) => [pointId, change]),
  );
  return points.map((point) => ({
    id: point.id,
    open:
      (changes.has(point.id) ? changes.get(point.id) : point.decision) === null,
  }));
}

export function usePointsAsShown(
  caseId: string,
  points: ReviewPoint[],
): ShownPoint[] {
  const running = useMutationState({
    filters: { mutationKey: savesKey(caseId), status: "pending" },
    select: ({ state }) => state.variables as Save,
  });
  return asShown(points, running);
}

// For the moment an answer comes, which is before the page is drawn again.
export function pointsAsShown(
  queryClient: QueryClient,
  caseId: string,
): ShownPoint[] {
  const points =
    queryClient.getQueryData<ReviewPoint[] | null>(reviewPointsKey(caseId)) ??
    [];
  const running = queryClient
    .getMutationCache()
    .findAll({ mutationKey: savesKey(caseId), status: "pending" })
    .map(({ state }) => state.variables as Save);
  return asShown(points, running);
}
