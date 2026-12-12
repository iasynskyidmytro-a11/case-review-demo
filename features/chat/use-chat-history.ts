import { useQuery } from "@tanstack/react-query";
import type { ChatMessage } from "@/lib/api/client";
import { useApiClient } from "@/lib/api/provider";

export function chatHistoryKey(caseId: string) {
  return ["cases", caseId, "chat", "messages"];
}

// `null` is the answer that the API has no such case. It is an answer and
// not a failure: asking again does not change it.
export function useChatHistory(caseId: string) {
  const api = useApiClient();

  return useQuery({
    queryKey: chatHistoryKey(caseId),
    queryFn: async ({ signal }): Promise<ChatMessage[] | null> => {
      const result = await api.listChatMessages(caseId, { signal });
      // The generated client gives `{}` for a 200 with no body, though its
      // type says a list.
      if (result.status === 200 && Array.isArray(result.data)) {
        return result.data;
      }
      if (result.status === 404) return null;
      throw new Error(
        `The API answered ${String(result.status)} with no list to the request for the chat history.`,
      );
    },
  });
}
