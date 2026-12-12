import type { Transport } from "@/lib/api/client";
import { DEMO_CASE, type ReviewPointFacts } from "@/lib/demo-data/fixtures";
import { type DemoStorage, emptyState } from "@/lib/demo-data/storage";
import {
  type Chat,
  type Run,
  requestAnswer,
  sendMessage,
} from "@/lib/mock-api/chat";
import {
  chatMessageInput,
  decisionInput,
  type Route,
  routeOf,
} from "@/lib/mock-api/requests";
import { json, noContent, problem } from "@/lib/mock-api/responses";
import {
  findPoint,
  removeDecision,
  reviewPoints,
  saveDecision,
} from "@/lib/mock-api/review-points";

export { MOCK_BASE_PATH } from "@/lib/mock-api/requests";

export const MOCK_TIMING = {
  answerMs: 200,
  slowAnswerMs: 2000,
  pieceMs: 60,
  slowPieceMs: 400,
} as const;

export type MockApiOptions = {
  storage: DemoStorage;
  // Asked when a request arrives and before anything is stored.
  sessionHasEnded?: () => boolean;
};

export type MockSwitches = {
  slow: boolean;
  failsNextSave: boolean;
  failsNextAnswer: boolean;
};

export type MockApi = {
  transport: Transport;
  setSlow: (slow: boolean) => void;
  failNextSave: (fails?: boolean) => void;
  failNextAnswer: (fails?: boolean) => void;
  // The same object until a switch is turned, by a call or by the save or
  // the answer that a failure was waiting for.
  switches: () => MockSwitches;
  onSwitch: (listener: () => void) => () => void;
  close: () => void;
};

function cancelled(why: string): DOMException {
  return new DOMException(why, "AbortError");
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason as Error);
      return;
    }
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason as Error);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });
}

export function createMockApi({
  storage,
  sessionHasEnded = () => false,
}: MockApiOptions): MockApi {
  const running = new Set<Run>();
  const listeners = new Set<() => void>();
  let switches: MockSwitches = {
    slow: false,
    failsNextSave: false,
    failsNextAnswer: false,
  };
  let closed = false;

  function turn(change: Partial<MockSwitches>): void {
    const next = { ...switches, ...change };
    if (
      next.slow === switches.slow &&
      next.failsNextSave === switches.failsNextSave &&
      next.failsNextAnswer === switches.failsNextAnswer
    ) {
      return;
    }
    switches = next;
    for (const listener of [...listeners]) listener();
  }

  const chat: Chat = {
    storage,
    answering: null,
    takeFailure() {
      if (!switches.failsNextAnswer) return false;
      turn({ failsNextAnswer: false });
      return true;
    },
    pieceMs: () =>
      switches.slow ? MOCK_TIMING.slowPieceMs : MOCK_TIMING.pieceMs,
    isOver,
  };

  function cancelRunning(why: string): void {
    for (const run of [...running]) run.cancel(cancelled(why));
  }

  function close(): void {
    if (closed) return;
    closed = true;
    cancelRunning("The session has ended.");
    storage.clear();
  }

  function isOver(): boolean {
    if (!closed && sessionHasEnded()) close();
    return closed;
  }

  function begin(signal: AbortSignal): Run {
    const controller = new AbortController();
    const follow = () => {
      controller.abort(signal.reason);
    };
    const run: Run = {
      signal: controller.signal,
      cancel(reason) {
        controller.abort(reason);
      },
      end() {
        signal.removeEventListener("abort", follow);
        running.delete(run);
      },
    };
    signal.addEventListener("abort", follow, { once: true });
    running.add(run);
    return run;
  }

  function saving(
    pointId: string,
    save: (point: ReviewPointFacts) => Response,
  ): Response {
    const point = findPoint(pointId);
    if (point === undefined) return problem("review-point-not-found");
    if (switches.failsNextSave) {
      turn({ failsNextSave: false });
      return problem("server-error");
    }
    return save(point);
  }

  // No wait inside: what it reads is still the newest data when it writes.
  function answer(route: Route, body: unknown, run: Run): Response {
    const { operation, caseId, pointId, messageId, invalid } = route;
    if (invalid !== undefined) return problem("invalid-request", invalid);
    if (operation === "resetDemo") return noContent();
    if (caseId !== DEMO_CASE.id) return problem("case-not-found");

    switch (operation) {
      case "getCase":
        return json(DEMO_CASE);
      case "listReviewPoints":
        return json(reviewPoints(storage.read()));
      case "putReviewPointDecision": {
        const input = decisionInput(body);
        if (typeof input === "string") {
          return problem("invalid-request", input);
        }
        return saving(pointId, (point) => saveDecision(storage, point, input));
      }
      case "deleteReviewPointDecision":
        return saving(pointId, (point) => removeDecision(storage, point));
      case "listChatMessages":
        return json(storage.read().messages);
      case "sendChatMessage": {
        const input = chatMessageInput(body);
        if (typeof input === "string") {
          return problem("invalid-request", input);
        }
        return sendMessage(chat, input, run);
      }
      case "requestChatAnswer":
        return requestAnswer(chat, messageId, run);
    }
  }

  const transport: Transport = async (request) => {
    if (isOver()) throw cancelled("The session has ended.");
    request.signal.throwIfAborted();
    const route = routeOf(request);
    // At once, before its delay: nothing that was running may finish after it.
    if (route.operation === "resetDemo") {
      cancelRunning("The demo data was put back.");
      storage.write(emptyState());
    }

    const run = begin(request.signal);
    try {
      const hasBody =
        route.operation === "putReviewPointDecision" ||
        route.operation === "sendChatMessage";
      const body: unknown = hasBody
        ? await request.json().catch(() => undefined)
        : undefined;
      await pause(
        switches.slow ? MOCK_TIMING.slowAnswerMs : MOCK_TIMING.answerMs,
        run.signal,
      );
      run.signal.throwIfAborted();
      if (isOver()) throw cancelled("The session has ended.");
      return answer(route, body, run);
    } finally {
      if (chat.answering !== run) run.end();
    }
  };

  return {
    transport,
    setSlow(slow) {
      turn({ slow });
    },
    failNextSave(fails = true) {
      turn({ failsNextSave: fails });
    },
    switches: () => switches,
    onSwitch(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    failNextAnswer(fails = true) {
      turn({ failsNextAnswer: fails });
    },
    close,
  };
}
