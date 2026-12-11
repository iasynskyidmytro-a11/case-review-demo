// @vitest-environment jsdom
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import { QueryProvider } from "@/app/cases/query-provider";
import { CaseHeader } from "@/features/case/case-header";
import { type ApiClient, type Case, createApiClient } from "@/lib/api/client";
import { ApiClientProvider } from "@/lib/api/provider";
import { DEMO_CASE } from "@/lib/demo-data/fixtures";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";
import { BASE_URL, openMock } from "@/lib/mock-api/test-kit";

const LOADING = "Loading the case...";
const FAILED = "The case could not be loaded.";
const TRY_AGAIN = { name: "Try again" };

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

function page(api: ApiClient, caseId: string) {
  return (
    <QueryProvider>
      <ApiClientProvider client={api}>
        <CaseHeader caseId={caseId} />
      </ApiClientProvider>
    </QueryProvider>
  );
}

// The query library tells React of an answer in a timer of its own.
async function wait(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

// The query library sets its timer while the clock of the test runs the
// timer of the mock, and such a timer is due 1 ms later.
async function waitForTheMock() {
  await wait(MOCK_TIMING.answerMs);
  await wait(1);
}

function heading(): HTMLElement {
  return screen.getByRole("heading", { level: 1 });
}

// A server that answers when the test says so.
function server() {
  const requests: Request[] = [];
  const answers: ((answer: Response | Error) => void)[] = [];
  const api = createApiClient({
    baseUrl: BASE_URL,
    transport: (request) => {
      requests.push(request);
      return new Promise<Response>((resolve, reject) => {
        answers.push((answer) => {
          if (answer instanceof Error) reject(answer);
          else resolve(answer);
        });
      });
    },
  });
  const answer = async (given: Response | Error) => {
    answers.shift()?.(given);
    await wait();
  };
  return { api, requests, answer };
}

function found(data: Case): Response {
  return Response.json(data);
}

function problem(status: number): Response {
  return Response.json(
    { title: "A problem", status, code: "problem" },
    { status, headers: { "content-type": "application/problem+json" } },
  );
}

describe("with the mock of the demo behind the API client", () => {
  it("says that the case is loading, then shows the client and the financial year of the answer", async () => {
    render(page(openMock().api, "demo"));

    expect(heading()).toHaveTextContent("Case");
    expect(screen.getByRole("status")).toHaveTextContent(LOADING);

    await waitForTheMock();

    expect(heading()).toHaveTextContent(DEMO_CASE.clientName);
    expect(
      screen.getByText("Financial year 2025: 1 July 2024 to 30 June 2025"),
    ).toBeVisible();
    expect(screen.queryByText(LOADING)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says that the case was not found when the API has none with that id, and offers no second try", async () => {
    render(page(openMock().api, "another-case"));

    await waitForTheMock();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This case was not found.",
    );
    expect(heading()).toHaveTextContent("Case");
    expect(screen.queryByText(LOADING)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("the request", () => {
  it("asks for the case of the route, and again for another case", async () => {
    const { api, requests, answer } = server();
    const shown = render(page(api, "case-7"));
    await answer(found({ ...DEMO_CASE, id: "case-7" }));

    shown.rerender(page(api, "case-8"));
    const whileLoading = heading().textContent;
    await answer(
      found({ id: "case-8", clientName: "Other Pty Ltd", financialYear: 2024 }),
    );

    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      `GET ${BASE_URL}/cases/case-7`,
      `GET ${BASE_URL}/cases/case-8`,
    ]);
    expect(whileLoading).toBe("Case");
    expect(heading()).toHaveTextContent("Other Pty Ltd");
    expect(
      screen.getByText("Financial year 2024: 1 July 2023 to 30 June 2024"),
    ).toBeVisible();
  });

  it("is cancelled when the page lets go of the header before the answer", async () => {
    const { api, requests } = server();
    const shown = render(page(api, "demo"));
    await wait();
    const wasRunning = requests.map(({ signal }) => signal.aborted);

    shown.unmount();

    expect(wasRunning).toEqual([false]);
    expect(requests[0].signal.aborted).toBe(true);
  });
});

describe("a failure", () => {
  it.each([
    ["a status of the spec that is not the case", () => problem(400)],
    ["a status the spec does not name", () => problem(500)],
    ["a lost connection", () => new TypeError("Failed to fetch")],
  ])(
    "is shown at once, with a way to try again: %s",
    async (_case, failure) => {
      const { api, requests, answer } = server();
      render(page(api, "demo"));

      await answer(failure());
      await wait(60_000);

      expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
      expect(screen.getByRole("button", TRY_AGAIN)).toHaveAttribute(
        "aria-disabled",
        "false",
      );
      expect(heading()).toHaveTextContent("Case");
      expect(screen.queryByText(LOADING)).toBeNull();
      expect(requests).toHaveLength(1);
    },
  );

  it("is asked again on a press, said again when it comes back, and gives way to the case with the focus on its heading", async () => {
    const { api, requests, answer } = server();
    render(page(api, "demo"));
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
    await answer(found(DEMO_CASE));

    expect(requests).toHaveLength(3);
    expect(heading()).toHaveTextContent(DEMO_CASE.clientName);
    expect(heading()).toHaveFocus();
    // The page is not scrolled to the heading.
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("does not take the focus from another control when the case comes", async () => {
    const { api, answer } = server();
    render(
      <>
        {page(api, "demo")}
        <button type="button">Sign out</button>
      </>,
    );
    await answer(problem(500));

    fireEvent.click(screen.getByRole("button", TRY_AGAIN));
    screen.getByRole("button", { name: "Sign out" }).focus();
    await answer(found(DEMO_CASE));

    expect(heading()).toHaveTextContent(DEMO_CASE.clientName);
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveFocus();
  });
});

describe("a request that the page repeats by itself", () => {
  const OTHER: Case = { ...DEMO_CASE, clientName: "Other Pty Ltd" };

  async function askAgain() {
    void getQueryClient().invalidateQueries();
    await wait();
  }

  it("leaves the case on the screen while it runs and when it fails, and moves no focus when it brings a change", async () => {
    const { api, requests, answer } = server();
    render(page(api, "demo"));
    await answer(found(DEMO_CASE));

    await askAgain();
    const whileAsking = {
      heading: heading().textContent,
      loading: screen.queryAllByText(LOADING).length,
    };
    await answer(problem(500));
    const afterFailure = {
      heading: heading().textContent,
      alerts: screen.queryAllByRole("alert").length,
      buttons: screen.queryAllByRole("button").length,
    };
    await askAgain();
    await answer(found(OTHER));

    expect(requests).toHaveLength(3);
    expect(whileAsking).toEqual({ heading: DEMO_CASE.clientName, loading: 0 });
    expect(afterFailure).toEqual({
      heading: DEMO_CASE.clientName,
      alerts: 0,
      buttons: 0,
    });
    expect(heading()).toHaveTextContent(OTHER.clientName);
    expect(document.body).toHaveFocus();
  });

  it("does not move the focus when it brings the case after a try of the user that failed", async () => {
    const { api, answer } = server();
    render(page(api, "demo"));
    await answer(problem(500));
    const tryAgain = screen.getByRole("button", TRY_AGAIN);
    tryAgain.focus();
    fireEvent.click(tryAgain);
    await answer(problem(500));
    tryAgain.blur();

    await askAgain();
    await answer(found(DEMO_CASE));

    expect(heading()).toHaveTextContent(DEMO_CASE.clientName);
    expect(heading()).not.toHaveFocus();
    expect(document.body).toHaveFocus();
  });
});

describe("a browser that says it has no network", () => {
  it('still sends the request on a press of "Try again", and shows its answer', async () => {
    const { api, requests, answer } = server();
    render(page(api, "demo"));
    await answer(new TypeError("Failed to fetch"));
    onlineManager.setOnline(false);

    fireEvent.click(screen.getByRole("button", TRY_AGAIN));
    await wait();
    const whileAsking = screen.getByRole("status").textContent;
    await answer(found(DEMO_CASE));

    expect(requests).toHaveLength(2);
    expect(whileAsking).toBe(LOADING);
    expect(heading()).toHaveTextContent(DEMO_CASE.clientName);
  });
});
