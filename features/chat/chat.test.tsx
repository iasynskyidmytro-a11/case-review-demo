// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import {
  ANSWER,
  AS_SHOWN,
  FIELD,
  HISTORY,
  history,
  list,
  MESSAGES,
  mockWith,
  page,
  QUESTION,
  shown,
} from "@/features/chat/test-kit";
import {
  problem,
  server,
  wait,
  waitForTheMock,
} from "@/lib/mock-api/component-test-kit";
import { BASE_URL, openMock } from "@/lib/mock-api/test-kit";

const LOADING = "Loading the chat...";
const FAILED = "The chat could not be loaded.";
const EMPTY = "No messages yet.";
const NOT_FOUND = "The chat of this case was not found.";
const TRY_AGAIN = { name: "Try again" };

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

function words(): HTMLElement | null {
  return screen.getByText(EMPTY).parentElement;
}

describe("with the mock of the demo behind the API client", () => {
  it("says that the chat is loading, then shows the messages in the order of the API, each with who wrote it and with its line breaks", async () => {
    render(page(mockWith(HISTORY).api));

    expect(screen.getByRole("status")).toHaveTextContent(LOADING);
    expect(screen.queryByRole("list", MESSAGES)).toBeNull();

    await waitForTheMock();

    expect(shown()).toEqual(AS_SHOWN);
    expect(screen.queryByText(LOADING)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
  });

  it("says in words that there are no messages yet", async () => {
    render(page(openMock().api));

    await waitForTheMock();

    expect(words()).toHaveTextContent(
      "No messages yet.Ask a question about this case.",
    );
    expect(screen.queryByRole("list", MESSAGES)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says that the chat was not found when the API has no such case, with no second try and no message field", async () => {
    render(page(mockWith(HISTORY).api, { caseId: "another-case" }));

    await waitForTheMock();

    expect(screen.getByRole("alert")).toHaveTextContent(NOT_FOUND);
    expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
    expect(screen.queryByRole("textbox", FIELD)).toBeNull();
    expect(screen.queryByRole("list", MESSAGES)).toBeNull();
  });

  it("shows the history again after a reload, with a new mock over the same storage", async () => {
    const first = render(page(mockWith(HISTORY).api));
    await waitForTheMock();
    first.unmount();
    getQueryClient().clear();

    render(page(openMock().api));
    await waitForTheMock();

    expect(shown()).toEqual(AS_SHOWN);
  });
});

describe("the request", () => {
  it("asks for the history of the case of the route", async () => {
    const { api, requests, answer } = server();
    render(page(api, { caseId: "case-7" }));

    await answer(history(HISTORY));

    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      `GET ${BASE_URL}/cases/case-7/chat/messages`,
    ]);
  });

  it("is cancelled when the page is left before the answer", async () => {
    const { api, requests } = server();
    const view = render(page(api));
    await wait();
    const wasRunning = requests.map(({ signal }) => signal.aborted);

    view.unmount();

    expect(wasRunning).toEqual([false]);
    expect(requests[0].signal.aborted).toBe(true);
  });

  it("is sent while the chat is not in the page, and not again when the chat comes into it", async () => {
    const { api, requests, answer } = server();
    const view = render(page(api, { chat: null }));
    await answer(history(HISTORY));
    const withoutTheChat = requests.length;

    view.rerender(page(api));
    await wait();

    expect(withoutTheChat).toBe(1);
    expect(shown()).toEqual(AS_SHOWN);
    expect(requests).toHaveLength(1);
  });
});

describe("a failure", () => {
  it.each([
    ["a status of the spec that is not the history", () => problem(400)],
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
      expect(screen.queryByRole("list", MESSAGES)).toBeNull();
      expect(screen.queryByRole("textbox", FIELD)).toBeNull();
      expect(requests).toHaveLength(1);
    },
  );

  it("is asked again on a press, said again when it comes back, and gives way to the messages with the focus on their list", async () => {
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
    await answer(history(HISTORY));

    expect(requests).toHaveLength(3);
    expect(shown()).toEqual(AS_SHOWN);
    expect(list()).toHaveFocus();
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
  });

  it("gives way to the words with the focus on them when the next try finds no messages", async () => {
    const { api, answer } = server();
    render(page(api));
    await answer(problem(500));
    const tryAgain = screen.getByRole("button", TRY_AGAIN);
    tryAgain.focus();

    fireEvent.click(tryAgain);
    await answer(history([]));

    expect(words()).toHaveFocus();
    expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
  });

  it("gives way to the message with the focus on it when the next try finds no such case", async () => {
    const { api, answer } = server();
    render(page(api));
    await answer(problem(500));
    const tryAgain = screen.getByRole("button", TRY_AGAIN);
    tryAgain.focus();

    fireEvent.click(tryAgain);
    await answer(problem(404));

    expect(screen.getByText(NOT_FOUND)).toHaveFocus();
    expect(screen.queryByRole("button", TRY_AGAIN)).toBeNull();
  });

  it("does not take the focus from another control when the history comes", async () => {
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
    await answer(history(HISTORY));

    expect(shown()).toEqual(AS_SHOWN);
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveFocus();
  });
});

describe("a request that the page repeats by itself", () => {
  const CHANGED = [QUESTION, { ...ANSWER, text: "An answer that has changed" }];

  async function askAgain() {
    void getQueryClient().invalidateQueries();
    await wait();
  }

  it("leaves the history on the screen while it runs and when it fails, and moves no focus when it brings a change", async () => {
    const { api, requests, answer } = server();
    render(page(api));
    await answer(history(HISTORY));

    await askAgain();
    const whileAsking = {
      messages: shown().length,
      loading: screen.queryAllByText(LOADING).length,
    };
    await answer(problem(500));
    const afterFailure = {
      messages: shown().length,
      alerts: screen.queryAllByRole("alert").length,
      tryAgain: screen.queryAllByRole("button", TRY_AGAIN).length,
    };
    await askAgain();
    await answer(history(CHANGED));

    expect(requests).toHaveLength(3);
    expect(whileAsking).toEqual({ messages: 2, loading: 0 });
    expect(afterFailure).toEqual({ messages: 2, alerts: 0, tryAgain: 0 });
    expect(shown()[1]).toEqual(["Assistant", "An answer that has changed"]);
    expect(document.body).toHaveFocus();
  });

  it("does not scroll the list that the user is reading", async () => {
    const { api, answer } = server();
    render(page(api));
    await answer(history(HISTORY));
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(300);
    list().scrollTop = 120;
    fireEvent.scroll(list());

    await askAgain();
    await answer(history(CHANGED));

    expect(shown()[1]).toEqual(["Assistant", "An answer that has changed"]);
    expect(list().scrollTop).toBe(120);
  });
});

describe("the list of messages", () => {
  it("opens at its end, and can be reached with the keyboard", async () => {
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(900);
    const { api, answer } = server();
    render(page(api));

    await answer(history(HISTORY));

    expect(list().scrollTop).toBe(900);
    expect(list()).toHaveAttribute("tabindex", "0");
  });
});

describe("the message field", () => {
  it.each([
    ["a history", HISTORY],
    ["no messages", []],
  ])(
    "stands under the messages with its label, also with %s",
    async (_case, messages) => {
      const { api, answer } = server();
      render(page(api));

      await answer(history(messages));

      const above = messages.length > 0 ? list() : words();
      const field = screen.getByRole("textbox", FIELD);
      expect(
        above?.compareDocumentPosition(field) ===
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(true);
    },
  );
});
