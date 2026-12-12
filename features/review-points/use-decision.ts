import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { reviewPointsKey } from "@/features/review-points/use-review-points";
import type { Decision, DecisionInput, ReviewPoint } from "@/lib/api/client";
import { useApiClient } from "@/lib/api/provider";

// `null` takes the decision away.
export type DecisionChange = DecisionInput | null;

export type Save = { pointId: string; change: DecisionChange; again: boolean };

export function savesKey(caseId: string) {
  return ["cases", caseId, "decisions"];
}

// A save that Reset or the end of the session cancelled has not failed.
function wasCancelled(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}

export function useDecision(
  caseId: string,
  pointId: string,
  onSaved: (change: DecisionChange) => void,
) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  // A second press can come before the page has heard of the first.
  const busy = useRef(false);

  const { mutate, reset, variables, isPending, isError, error } = useMutation({
    mutationKey: savesKey(caseId),
    mutationFn: async ({ change }: Save): Promise<Decision | null> => {
      if (change === null) {
        const result = await api.deleteReviewPointDecision(caseId, pointId);
        if (result.status === 204) return null;
        throw new Error(
          `The API answered ${String(result.status)} to the undo of a decision.`,
        );
      }
      const result = await api.putReviewPointDecision(caseId, pointId, change);
      // The generated client gives `{}` for a 200 with no body.
      const saved = result.status === 200 ? result.data.decision : null;
      if (saved) return saved;
      throw new Error(
        `The API answered ${String(result.status)} with no decision to the save of one.`,
      );
    },
    onSuccess: async (saved, { change }) => {
      const list = { queryKey: reviewPointsKey(caseId) };
      // The answer to a request for the list that was sent before this save
      // worked would put the old state back. Such a request is dropped, and
      // asked for again: whoever sent it still needs the list, and the
      // library ends a dropped request with the old data and no failure.
      const wasAsked = queryClient.isFetching(list) > 0;
      await queryClient.cancelQueries(list);
      queryClient.setQueryData<ReviewPoint[] | null>(list.queryKey, (points) =>
        points?.map((point) =>
          point.id === pointId ? { ...point, decision: saved } : point,
        ),
      );
      onSaved(change);
      if (wasAsked) void queryClient.invalidateQueries(list);
    },
    onSettled: () => {
      busy.current = false;
    },
  });

  function save(change: DecisionChange, again: boolean) {
    if (busy.current) return;
    busy.current = true;
    mutate({ pointId, change, again });
  }

  return {
    saving: isPending ? variables : undefined,
    failed: isError && !wasCancelled(error) ? variables : undefined,
    save: (change: DecisionChange) => {
      save(change, false);
    },
    tryAgain: () => {
      if (variables !== undefined) save(variables.change, true);
    },
    dismiss: reset,
  };
}
