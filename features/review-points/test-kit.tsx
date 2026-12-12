import { screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { QueryProvider } from "@/app/cases/query-provider";
import { ReviewPoints } from "@/features/review-points/review-points";
import type { ApiClient, Decision, ReviewPoint } from "@/lib/api/client";
import { ApiClientProvider } from "@/lib/api/provider";
import { REVIEW_POINTS } from "@/lib/demo-data/fixtures";
import { wait, waitForTheMock } from "@/lib/mock-api/component-test-kit";

export const POINTS: ReviewPoint[] = REVIEW_POINTS.map((point) => ({
  ...point,
  decision: null,
}));

export const ACCEPTED: Decision = {
  outcome: "accepted",
  decidedAt: "2025-08-14T03:20:00.000Z",
};

export function page(api: ApiClient, beside?: ReactNode) {
  return (
    <QueryProvider>
      <ApiClientProvider client={api}>
        {beside}
        <ReviewPoints caseId="demo" />
      </ApiClientProvider>
    </QueryProvider>
  );
}

export function list(points: ReviewPoint[]): Response {
  return Response.json(points);
}

export function card(index: number) {
  return within(screen.getAllByRole("listitem")[index]);
}

export function button(index: number, name: string): HTMLElement {
  return card(index).getByRole("button", { name });
}

export function heading(index: number): HTMLElement {
  return card(index).getByRole("heading", { level: 3 });
}

export function state(index: number): string | null {
  return card(index).getByText(/^(Open|Accepted|Rejected)$/).textContent;
}

export function states(): (string | null)[] {
  return screen.getAllByRole("listitem").map((_, index) => state(index));
}

// The answer of the mock, then what a save does after its answer: it lets
// go of the requests for the list, and tells the page.
export async function saved(): Promise<void> {
  await waitForTheMock();
  await wait(1);
}
