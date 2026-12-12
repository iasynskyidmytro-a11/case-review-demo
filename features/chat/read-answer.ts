import type { AnswerEnd } from "@/features/chat/exchanges";
import type { ApiClient, ChatMessageInput } from "@/lib/api/client";

type AnswerResponse =
  | Awaited<ReturnType<ApiClient["sendChatMessage"]>>
  | Awaited<ReturnType<ApiClient["requestChatAnswer"]>>;

type Refused = { state: "refused"; status: number; code: unknown };

function wasCancelled(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}

// The body of a refusal is typed as a problem, but the generated client
// gives a text when the answer is not JSON.
function codeOf(data: unknown): unknown {
  return typeof data === "object" && data !== null && "code" in data
    ? data.code
    : undefined;
}

// Reads one answer to its end. `signal` is the one given to the request: it
// tells an answer the page stopped from one that broke off, and from one
// that a reset or the end of the session cancelled.
async function readAnswer(
  ask: () => Promise<AnswerResponse>,
  signal: AbortSignal,
  onPiece: (text: string) => void,
): Promise<AnswerEnd | Refused> {
  try {
    const result = await ask();
    if (result.status !== 200) {
      return {
        state: "refused",
        status: result.status,
        code: codeOf(result.data),
      };
    }
    for await (const event of result.stream) {
      if (signal.aborted) break;
      if (event.type === "delta") onPiece(event.text);
      else if (event.type === "done") {
        return { state: "done", text: event.message.text };
      } else return { state: "failed" };
    }
  } catch (error) {
    if (!signal.aborted) {
      return { state: wasCancelled(error) ? "cancelled" : "failed" };
    }
  }
  return { state: signal.aborted ? "stopped" : "failed" };
}

type Reading = {
  api: ApiClient;
  caseId: string;
  question: ChatMessageInput;
  signal: AbortSignal;
  onPiece: (text: string) => void;
};

export async function readFirstAnswer({
  api,
  caseId,
  question,
  signal,
  onPiece,
}: Reading): Promise<AnswerEnd> {
  const end = await readAnswer(
    () => api.sendChatMessage(caseId, question, { signal }),
    signal,
    onPiece,
  );
  return end.state === "refused" ? { state: "failed" } : end;
}

// Asks for the answer by the id of the question, which stores nothing. The
// question is sent again only when the API says that it does not have it.
// `exists` means that the API holds a whole answer already.
export async function readAnswerAgain(
  reading: Reading,
): Promise<AnswerEnd | { state: "exists" }> {
  const { api, caseId, question, signal, onPiece } = reading;
  const end = await readAnswer(
    () => api.requestChatAnswer(caseId, question.id, { signal }),
    signal,
    onPiece,
  );
  if (end.state !== "refused") return end;
  if (end.status === 404 && end.code === "message-not-found") {
    return readFirstAnswer(reading);
  }
  return end.status === 409 && end.code === "answer-exists"
    ? { state: "exists" }
    : { state: "failed" };
}
