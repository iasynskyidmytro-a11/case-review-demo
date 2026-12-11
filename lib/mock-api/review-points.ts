import type { Decision, DecisionInput, ReviewPoint } from "@/lib/api/client";
import { REVIEW_POINTS, type ReviewPointFacts } from "@/lib/demo-data/fixtures";
import type { DemoState, DemoStorage } from "@/lib/demo-data/storage";
import { json, noContent } from "@/lib/mock-api/responses";

export function findPoint(pointId: string): ReviewPointFacts | undefined {
  return REVIEW_POINTS.find((point) => point.id === pointId);
}

export function reviewPoints(state: DemoState): ReviewPoint[] {
  return REVIEW_POINTS.map((point) => ({
    ...point,
    decision: state.decisions[point.id] ?? null,
  }));
}

export function saveDecision(
  storage: DemoStorage,
  point: ReviewPointFacts,
  { outcome, note }: DecisionInput,
): Response {
  const state = storage.read();
  const stored = state.decisions[point.id];
  if (stored?.outcome === outcome && stored.note === note) {
    return json({ ...point, decision: stored });
  }
  const decision: Decision = {
    outcome,
    ...(note === undefined ? {} : { note }),
    decidedAt: new Date().toISOString(),
  };
  storage.write({
    ...state,
    decisions: { ...state.decisions, [point.id]: decision },
  });
  return json({ ...point, decision });
}

export function removeDecision(
  storage: DemoStorage,
  point: ReviewPointFacts,
): Response {
  const state = storage.read();
  if (state.decisions[point.id] !== undefined) {
    const others = Object.entries(state.decisions).filter(
      ([id]) => id !== point.id,
    );
    storage.write({ ...state, decisions: Object.fromEntries(others) });
  }
  return noContent();
}
