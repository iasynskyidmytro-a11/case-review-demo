import { useQuery } from "@tanstack/react-query";
import type { Case } from "@/lib/api/client";
import { useApiClient } from "@/lib/api/provider";

// `null` is the answer that the API has no such case. It is an answer and
// not a failure: asking again does not change it.
export function useCase(caseId: string) {
  const api = useApiClient();

  return useQuery({
    queryKey: ["cases", caseId],
    queryFn: async ({ signal }): Promise<Case | null> => {
      const result = await api.getCase(caseId, { signal });
      if (result.status === 200) return result.data;
      if (result.status === 404) return null;
      // 400 says the id is not valid, which the route has already checked.
      // Like a status the spec does not name, it is a failure.
      throw new Error(
        `The API answered ${String(result.status)} to the request for a case.`,
      );
    },
  });
}
