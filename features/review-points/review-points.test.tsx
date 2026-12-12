// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import { QueryProvider } from "@/app/cases/query-provider";
import { ReviewPoints } from "@/features/review-points/review-points";
import type { ApiClient, ReviewPoint } from "@/lib/api/client";
import { ApiClientProvider } from "@/lib/api/provider";
import { REVIEW_POINTS } from "@/lib/demo-data/fixtures";
import {
  problem,
  server,
  wait,
  waitForTheMock,
} from "@/lib/mock-api/component-test-kit";
import { BASE_URL, openMock, settled } from "@/lib/mock-api/test-kit";

const LOADING = "Loading the review points...";
const FAILED = "The review points could not be loaded.";
const EMPTY = "This case has no review points.";
const NOT_FOUND = "The review points of this case were not found.";
const TRY_AGAIN = { name: "Try again" };

const POINTS: ReviewPoint[] = REVIEW_POINTS.map((point) => ({
  ...point,
  decision: null,
}));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

function page(api: ApiClient, caseId = "demo") {
  return (
    <QueryProvider>
      <ApiClientProvider client={api}>
        <ReviewPoints caseId={caseId} />
      </ApiClientProvider>
    </QueryProvider>
  );
}

function cards(): HTMLElement[] {
  return screen.queryAllByRole("listitem");
}

function titles(): (string | null)[] {
  return screen
    .queryAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);
}

function states(): (string | null)[] {
  return cards().map(
    (card) => within(card).getByText(/^(Open|Accepted|Rejected)$/).textContent,
  );
}

function list(points: ReviewPoint[]): Response {
  return Response.json(points);
}

describe("with the mock of the demo behind the API client", () => {
  it("says that the review points are loading, then shows the six points of the demo in the order of the API", async () => {
    render(page(openMock().api));

    expect(screen.getByRole("status")).toHaveTextContent(LOADING);
    expect(cards()).toHaveLength(0);

    await waitForTheMock();

    expect(titles()).toEqual(REVIEW_POINTS.map(({ title }) => title));
    expect(cards()).toHaveLength(6);
    expect(states()).toEqual(Array(6).fill("Status: Open"));
    expect(screen.queryByText(LOADING)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
  });

  it("shows of a point what was found, the figure in Australian dollars, the document with its place and the suggested next step", async () => {
    render(page(openMock().api));
    await waitForTheMock();
    const [point] = REVIEW_POINTS;
    const card = within(cards()[0]);

    expect(card.getByText(point.finding)).toBeVisible();
    expect(card.getByText("Motor vehicle expenses").tagName).toBe("DT");
    expect(card.getByText("$18,450.00").tagName).toBe("DD");
    expect(card.getByText("Source document").tagName).toBe("DT");
    expect(card.getByText("General ledger FY2025.xlsx").tagName).toBe("DD");
    expect(card.getByText('Sheet "Expenses", row 42')).toBeVisible();
    expect(card.getByText("Suggested next step").tagName).toBe("DT");
    expect(card.getByText(point.suggestion).tagName).toBe("DD");
    expect(card.queryByRole("link")).toBeNull();
    expect(card.queryByText("Note")).toBeNull();
  });

  it("shows a document that has no place by its name alone", async () => {
    render(page(openMock().api));
    await waitForTheMock();

    const source = within(cards()[2]).getByText("Invoice 2041.pdf");

    expect(source.tagName).toBe("DD");
    expect(source).toHaveTextContent(/^Invoice 2041\.pdf$/);
  });

  it("shows a decision that is stored: accepted, and rejected with its note", async () => {
    const { api } = openMock();
    const note = "The client says it was paid on time. Receipt requested.";
    await settled(
      api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
    );
    await settled(
      api.putReviewPointDecision("demo", "rp-2", { outcome: "rejected", note }),
    );

    render(page(api));
    await waitForTheMock();

    expect(states()).toEqual([
      "Status: Accepted",
      "Status: Rejected",
      "Status: Open",
      "Status: Open",
      "Status: Open",
      "Status: Open",
    ]);
    expect(within(cards()[1]).getByText("Note").tagName).toBe("DT");
    expect(within(cards()[1]).getByText(note).tagName).toBe("DD");
    expect(within(cards()[0]).queryByText("Note")).toBeNull();
  });
});

describe("the request", () => {
  it("asks for the points of the case of the route, and again for another case", async () => {
    const { api, requests, answer } = server();
    const shown = render(page(api, "case-7"));
    await answer(list(POINTS));

    shown.rerender(page(api, "case-8"));
    const whileLoading = cards().length;
    await answer(list([{ ...POINTS[0], title: "A point of another case" }]));

    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      `GET ${BASE_URL}/cases/case-7/review-points`,
      `GET ${BASE_URL}/cases/case-8/review-points`,
    ]);
    expect(whileLoading).toBe(0);
    expect(titles()).toEqual(["A point of another case"]);
  });

  it("is cancelled when the page lets go of the list before the answer", async () => {
    const { api, requests } = server();
    const shown = render(page(api));
    await wait();
    const wasRunning = requests.map(({ signal }) => signal.aborted);

    shown.unmount();

    expect(wasRunning).toEqual([false]);
    expect(requests[0].signal.aborted).toBe(true);
  });
});

describe("an answer that is not a list of points", () => {
  it("says in words that the case has no review points", async () => {
    const { api, answer } = server();
    render(page(api));

    await answer(list([]));

    expect(screen.getByText(EMPTY)).toBeVisible();
    expect(cards()).toHaveLength(0);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
  });

  it("says that the points were not found when the API has no such case, and offers no second try", async () => {
    const { api, requests, answer } = server();
    render(page(api));

    await answer(problem(404));
    await wait(60_000);

    expect(screen.getByRole("alert")).toHaveTextContent(NOT_FOUND);
    expect(screen.queryByText(LOADING)).toBeNull();
    expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
    expect(requests).toHaveLength(1);
  });
});

describe("a failure", () => {
  it.each([
    ["a status of the spec that is not the list", () => problem(400)],
    ["a status the spec does not name", () => problem(500)],
    ["a lost connection", () => new TypeError("Failed to fetch")],
    [
      "the success status with no list in the answer",
      () => new Response(null, { status: 200 }),
    ],
  ])(
    "is shown at once, with a way to try again: %s",
    async (_case, failure) => {
      const { api, requests, answer } = server();
      render(page(api));

      await answer(failure());
      await wait(60_000);

      expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
      expect(screen.getByRole("button", TRY_AGAIN)).toHaveAttribute(
        "aria-disabled",
        "false",
      );
      expect(screen.queryByText(EMPTY)).toBeNull();
      expect(screen.queryByText(LOADING)).toBeNull();
      expect(cards()).toHaveLength(0);
      expect(requests).toHaveLength(1);
    },
  );

  it("is asked again on a press, said again when it comes back, and gives way to the list with the focus on its first point", async () => {
    const { api, requests, answer } = server();
    render(page(api));
    await answer(problem(500));
    const tryAgain = screen.getByRole("button", TRY_AGAIN);
    tryAgain.focus();

    fireEvent.click(tryAgain);
    await wait();
    const whileAsking = {
      message: screen.getByRole("status").textContent,
      alerts: screen.queryAllByRole("alert").length,
      button: tryAgain.getAttribute("aria-disabled"),
    };
    fireEvent.click(tryAgain);
    await answer(new TypeError("Failed to fetch"));

    expect(whileAsking).toEqual({
      message: LOADING,
      alerts: 0,
      button: "true",
    });
    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(tryAgain).toHaveFocus();
    expect(requests).toHaveLength(2);

    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    fireEvent.click(tryAgain);
    await answer(list(POINTS));

    const [first, second] = screen.getAllByRole("heading", { level: 3 });
    expect(requests).toHaveLength(3);
    expect(first).toHaveTextContent(POINTS[0].title);
    expect(first).toHaveFocus();
    expect(second).not.toHaveFocus();
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
  });

  it.each([
    ["no points", () => list([]), EMPTY],
    ["no such case", () => problem(404), NOT_FOUND],
  ])(
    "gives way to the message with the focus on it when the next try finds %s",
    async (_case, found, message) => {
      const { api, answer } = server();
      render(page(api));
      await answer(problem(500));
      const tryAgain = screen.getByRole("button", TRY_AGAIN);
      tryAgain.focus();

      fireEvent.click(tryAgain);
      await answer(found());

      expect(screen.getByText(message)).toHaveFocus();
      expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
    },
  );

  it("does not take the focus from another control when the points come", async () => {
    const { api, answer } = server();
    render(
      <>
        {page(api)}
        <button type="button">Sign out</button>
      </>,
    );
    await answer(problem(500));

    fireEvent.click(screen.getByRole("button", TRY_AGAIN));
    screen.getByRole("button", { name: "Sign out" }).focus();
    await answer(list(POINTS));

    expect(cards()).toHaveLength(6);
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveFocus();
  });
});

describe("a request that the page repeats by itself", () => {
  const CHANGED: ReviewPoint[] = [
    { ...POINTS[0], title: "A title that has changed" },
    ...POINTS.slice(1),
  ];

  async function askAgain() {
    void getQueryClient().invalidateQueries();
    await wait();
  }

  it("leaves the list on the screen while it runs and when it fails, and moves no focus when it brings a change", async () => {
    const { api, requests, answer } = server();
    render(page(api));
    await answer(list(POINTS));

    await askAgain();
    const whileAsking = {
      points: cards().length,
      loading: screen.queryAllByText(LOADING).length,
    };
    await answer(problem(500));
    const afterFailure = {
      points: cards().length,
      alerts: screen.queryAllByRole("alert").length,
      tryAgain: screen.queryAllByRole("button", TRY_AGAIN).length,
    };
    await askAgain();
    await answer(list(CHANGED));

    expect(requests).toHaveLength(3);
    expect(whileAsking).toEqual({ points: 6, loading: 0 });
    expect(afterFailure).toEqual({ points: 6, alerts: 0, tryAgain: 0 });
    expect(titles()[0]).toBe("A title that has changed");
    expect(document.body).toHaveFocus();
  });

  it("does not move the focus when it brings the list after a try of the user that failed", async () => {
    const { api, answer } = server();
    render(page(api));
    await answer(problem(500));
    const tryAgain = screen.getByRole("button", TRY_AGAIN);
    tryAgain.focus();
    fireEvent.click(tryAgain);
    await answer(problem(500));
    tryAgain.blur();

    await askAgain();
    await answer(list(POINTS));

    expect(cards()).toHaveLength(6);
    expect(document.body).toHaveFocus();
  });
});
