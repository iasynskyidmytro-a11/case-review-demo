import { useQuery } from "@tanstack/react-query";
import type { ApiClient, ReviewPoint } from "@/lib/api/client";
import { useApiClient } from "@/lib/api/provider";

export function reviewPointsKey(caseId: string) {
  return ["cases", caseId, "review-points"];
}

function reviewPointsQuery(api: ApiClient, caseId: string) {
  return {
    queryKey: reviewPointsKey(caseId),
    queryFn: async ({
      signal,
    }: {
      signal: AbortSignal;
    }): Promise<ReviewPoint[] | null> => {
      const result = await api.listReviewPoints(caseId, { signal });
      // The generated client gives `{}` for a 200 with no body, though its
      // type says a list. That is a failure, not a case with no points.
      if (result.status === 200 && Array.isArray(result.data)) {
        return result.data;
      }
      if (result.status === 404) return null;
      throw new Error(
        `The API answered ${String(result.status)} with no list to the request for the review points.`,
      );
    },
  };
}

// `null` is the answer that the API has no such case. It is an answer and
// not a failure: asking again does not change it.
export function useReviewPoints(caseId: string) {
  return useQuery(reviewPointsQuery(useApiClient(), caseId));
}

// For a part of the page that comes when the list is already there. It
// reads the list and does not ask for it once more, as the library does for
// every new reader of an answer.
export function useLoadedReviewPoints(caseId: string): ReviewPoint[] {
  const { data } = useQuery({
    ...reviewPointsQuery(useApiClient(), caseId),
    refetchOnMount: false,
  });
  return data ?? [];
}
