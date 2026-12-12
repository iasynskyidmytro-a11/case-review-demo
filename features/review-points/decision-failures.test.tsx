// @vitest-environment jsdom
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import {
  ACCEPTED,
  button,
  card,
  heading,
  list,
  POINTS,
  page,
  saved,
  state,
} from "@/features/review-points/test-kit";
import {
  problem,
  server,
  wait,
  waitForTheMock,
} from "@/lib/mock-api/component-test-kit";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";
import { openMock, settled } from "@/lib/mock-api/test-kit";

const TITLE = POINTS[0].title;
const NOT_SAVED = `The decision on "${TITLE}" was not saved.`;
const NOT_UNDONE = `The decision on "${TITLE}" was not undone.`;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

async function shown() {
  const kit = openMock();
  render(page(kit.api));
  await waitForTheMock();
  return kit;
}

async function shownOnAServer(points = POINTS) {
  const kit = server();
  render(page(kit.api));
  await kit.answer(list(points));
  return kit;
}

function methods(requests: Request[]): string[] {
  return requests.map(({ method }) => method);
}

describe("a save that fails", () => {
  it("is rolled back and said on the card, and Try again saves the same decision with its note", async () => {
    const { storage, mock } = await shown();
    mock.failNextSave();
    fireEvent.click(button(0, "Reject"));
    fireEvent.change(card(0).getByRole("textbox"), {
      target: { value: "A note to keep." },
    });

    fireEvent.click(button(0, "Reject"));
    await saved();

    expect(state(0)).toBe("Status: Open");
    expect(card(0).getByRole("alert")).toHaveTextContent(NOT_SAVED);
    expect(card(0).queryByText("A note to keep.")).toBeNull();
    expect(card(0).queryByText("Saving...")).toBeNull();
    expect(storage.read().decisions).toEqual({});
    expect(button(0, "Reject")).toHaveFocus();
    expect(button(0, "Accept")).toHaveAttribute("aria-disabled", "false");

    const tryAgain = button(0, "Try again");
    tryAgain.focus();
    fireEvent.click(tryAgain);
    await wait();
    const whileAsking = {
      state: state(0),
      note: card(0).getByText("A note to keep.").tagName,
      alerts: card(0).queryAllByRole("alert").length,
      tryAgain: tryAgain.getAttribute("aria-disabled"),
      focus: document.activeElement === tryAgain,
    };
    await saved();

    expect(whileAsking).toEqual({
      state: "Status: Rejected",
      note: "DD",
      alerts: 0,
      tryAgain: "true",
      focus: true,
    });
    expect(storage.read().decisions["rp-1"]).toMatchObject({
      outcome: "rejected",
      note: "A note to keep.",
    });
    expect(card(0).queryByRole("alert")).toBeNull();
    expect(card(0).queryByRole("button", { name: "Try again" })).toBeNull();
    expect(heading(1)).toHaveFocus();
  });

  it("is said again when the next try fails too", async () => {
    const { mock } = await shown();
    mock.failNextSave();
    fireEvent.click(button(0, "Accept"));
    await saved();
    const tryAgain = button(0, "Try again");
    tryAgain.focus();

    mock.failNextSave();
    fireEvent.click(tryAgain);
    await wait();
    const alertsWhileAsking = card(0).queryAllByRole("alert").length;
    await saved();

    expect(alertsWhileAsking).toBe(0);
    expect(card(0).getByRole("alert")).toHaveTextContent(NOT_SAVED);
    expect(tryAgain).toHaveFocus();
    expect(tryAgain).toHaveAttribute("aria-disabled", "false");
    expect(state(0)).toBe("Status: Open");
  });

  it("can be closed with no other request, and the focus goes to the point", async () => {
    const { requests, answer } = await shownOnAServer();
    fireEvent.click(button(0, "Accept"));
    await wait();
    await answer(problem(500));
    const dismiss = button(0, "Dismiss");
    dismiss.focus();

    fireEvent.click(dismiss);
    await wait();

    expect(methods(requests)).toEqual(["GET", "PUT"]);
    expect(card(0).queryByRole("alert")).toBeNull();
    expect(card(0).queryByRole("button", { name: "Try again" })).toBeNull();
    expect(card(0).queryByRole("button", { name: "Dismiss" })).toBeNull();
    expect(state(0)).toBe("Status: Open");
    expect(button(0, "Accept")).toHaveAttribute("aria-disabled", "false");
    expect(heading(0)).toHaveFocus();
  });

  it.each([
    ["the answer that the change was not saved", () => problem(500)],
    ["a status the spec does not name", () => problem(503)],
    ["the answer that there is no such point", () => problem(404)],
    ["a lost connection", () => new TypeError("Failed to fetch")],
    [
      "the success status with no decision in the answer",
      () => new Response(null, { status: 200 }),
    ],
  ])("is what the page takes %s for", async (_case, failure) => {
    const { answer } = await shownOnAServer();

    fireEvent.click(button(0, "Accept"));
    await wait();
    await answer(failure());
    await wait(60_000);

    expect(card(0).getByRole("alert")).toHaveTextContent(NOT_SAVED);
    expect(state(0)).toBe("Status: Open");
  });

  it("leaves the decision in its place when it was an undo, and says so", async () => {
    const { requests, answer } = await shownOnAServer([
      { ...POINTS[0], decision: ACCEPTED },
      ...POINTS.slice(1),
    ]);
    const undo = button(0, "Undo");
    undo.focus();

    fireEvent.click(undo);
    await wait();
    await answer(problem(500));

    expect(methods(requests)).toEqual(["GET", "DELETE"]);
    expect(card(0).getByRole("alert")).toHaveTextContent(NOT_UNDONE);
    expect(state(0)).toBe("Status: Accepted");
    expect(undo).toHaveFocus();
    expect(undo).toHaveAttribute("aria-disabled", "false");
  });
});

describe("two saves at the same moment", () => {
  it("both count", async () => {
    const { storage, mock } = await shown();
    mock.setSlow(true);

    fireEvent.click(button(0, "Accept"));
    fireEvent.click(button(1, "Reject"));
    fireEvent.click(button(1, "Reject"));
    await wait();
    const whileSaving = [state(0), state(1), state(2)];
    await wait(MOCK_TIMING.slowAnswerMs);
    await wait(1);

    expect(whileSaving).toEqual([
      "Status: Accepted",
      "Status: Rejected",
      "Status: Open",
    ]);
    expect(storage.read().decisions).toMatchObject({
      "rp-1": { outcome: "accepted" },
      "rp-2": { outcome: "rejected" },
    });
    expect([state(0), state(1)]).toEqual([
      "Status: Accepted",
      "Status: Rejected",
    ]);
  });

  it("do not touch each other when one of them fails", async () => {
    const { storage, mock } = await shown();
    mock.setSlow(true);
    mock.failNextSave();

    fireEvent.click(button(0, "Accept"));
    fireEvent.click(button(1, "Accept"));
    await wait(MOCK_TIMING.slowAnswerMs);
    await wait(1);
    await wait(1);

    expect([state(0), state(1)]).toEqual(["Status: Open", "Status: Accepted"]);
    expect(Object.keys(storage.read().decisions)).toEqual(["rp-2"]);
    expect(card(0).getByRole("alert")).toHaveTextContent(NOT_SAVED);
    expect(card(1).queryByRole("alert")).toBeNull();
    expect(button(1, "Undo")).toBeVisible();
  });
});

describe("a second press", () => {
  it("sends nothing while the first save is running", async () => {
    const { requests, answer } = await shownOnAServer();
    const accept = button(0, "Accept");

    fireEvent.click(accept);
    fireEvent.click(accept);
    await wait();
    fireEvent.click(accept);
    await wait();
    const sent = methods(requests);
    const body: unknown = await settled(requests[1].json());
    await answer(Response.json({ ...POINTS[0], decision: ACCEPTED }));

    expect(sent).toEqual(["GET", "PUT"]);
    expect(body).toEqual({ outcome: "accepted" });
    expect(state(0)).toBe("Status: Accepted");
    expect(button(0, "Undo")).toBeVisible();
  });
});

describe("a request for the list that was sent before a save worked", () => {
  it("does not put the old state back when its answer comes after the save, and is asked for again", async () => {
    const { requests, answer } = await shownOnAServer();
    fireEvent.click(button(0, "Accept"));
    await wait();
    void getQueryClient().invalidateQueries();
    await wait();
    const sent = methods(requests);

    await answer(Response.json({ ...POINTS[0], decision: ACCEPTED }));
    await answer(list(POINTS));
    await wait(1);
    const afterTheOldAnswer = state(0);
    await answer(
      list([
        { ...POINTS[0], decision: ACCEPTED },
        { ...POINTS[1], decision: ACCEPTED },
        ...POINTS.slice(2),
      ]),
    );

    expect(sent).toEqual(["GET", "PUT", "GET"]);
    expect(requests[2].signal.aborted).toBe(true);
    expect(methods(requests)).toEqual(["GET", "PUT", "GET", "GET"]);
    expect(afterTheOldAnswer).toBe("Status: Accepted");
    expect([state(0), state(1)]).toEqual([
      "Status: Accepted",
      "Status: Accepted",
    ]);
    expect(button(0, "Undo")).toBeVisible();
  });

  it("does not hide a save that is still running when its answer comes first", async () => {
    const { answer } = await shownOnAServer();
    void getQueryClient().invalidateQueries();
    await wait();
    fireEvent.click(button(0, "Accept"));
    await wait();

    await answer(list(POINTS));
    const afterTheList = state(0);
    await answer(Response.json({ ...POINTS[0], decision: ACCEPTED }));

    expect(afterTheList).toBe("Status: Accepted");
    expect(state(0)).toBe("Status: Accepted");
  });
});

describe("a save that was cancelled", () => {
  it.each([
    [
      "by a reset of the demo data",
      ({ api }: ReturnType<typeof openMock>) => {
        void api.resetDemo();
      },
    ],
    [
      "by the end of the session",
      ({ mock }: ReturnType<typeof openMock>) => {
        mock.close();
      },
    ],
  ])("%s is rolled back and shows no error", async (_case, cancel) => {
    const kit = await shown();
    kit.mock.setSlow(true);
    fireEvent.click(button(0, "Accept"));
    await wait();
    const whileSaving = state(0);

    cancel(kit);
    await wait(MOCK_TIMING.slowAnswerMs);
    await wait(1);

    expect(whileSaving).toBe("Status: Accepted");
    expect(state(0)).toBe("Status: Open");
    expect(card(0).queryByRole("alert")).toBeNull();
    expect(card(0).queryByRole("button", { name: "Try again" })).toBeNull();
    expect(card(0).queryByText("Saving...")).toBeNull();
    expect(button(0, "Accept")).toHaveAttribute("aria-disabled", "false");
  });
});
