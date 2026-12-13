// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import {
  button,
  card,
  heading,
  page,
  saved,
  state,
} from "@/features/review-points/test-kit";
import { REVIEW_POINTS } from "@/lib/demo-data/fixtures";
import { wait, waitForTheMock } from "@/lib/mock-api/component-test-kit";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";
import { openMock, settled } from "@/lib/mock-api/test-kit";

const NO_OPEN = "No open points. Every point is decided.";
const NO_DECIDED = "No decided points yet.";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

async function shownWith(decided: string[] = []) {
  const kit = openMock();
  for (const pointId of decided) {
    await settled(
      kit.api.putReviewPointDecision("demo", pointId, { outcome: "accepted" }),
    );
  }
  render(page(kit.api, <button type="button">Sign out</button>));
  await waitForTheMock();
  return kit;
}

// As they are shown: the words that only a screen reader is given are left
// out.
function choices(): string[] {
  return screen.getAllByRole("radio").map((radio) => {
    const label = radio.closest("label")?.cloneNode(true) as HTMLElement;
    for (const unseen of label.querySelectorAll(".sr-only")) unseen.remove();
    return `${label.textContent.trim()}${(radio as HTMLInputElement).checked ? " *" : ""}`;
  });
}

function choose(name: "All" | "Open" | "Decided") {
  fireEvent.click(screen.getByRole("radio", { name: new RegExp(`^${name} `) }));
}

function titles(): (string | null)[] {
  return screen
    .queryAllByRole("heading", { level: 3 })
    .map((title) => title.textContent);
}

const TITLES = REVIEW_POINTS.map(({ title }) => title);

describe("the filter", () => {
  it("starts with All, in a group with a name, and counts the points of each choice", async () => {
    await shownWith(["rp-2", "rp-5"]);

    expect(
      screen.getByRole("group", { name: "Show the review points" }),
    ).toBeVisible();
    expect(choices()).toEqual(["All 6 *", "Open 4", "Decided 2"]);
    expect(titles()).toEqual(TITLES);
  });

  it("names each choice by the words that are shown and then says what is counted", async () => {
    await shownWith(["rp-2"]);

    for (const name of ["All 6 points", "Open 5 points", "Decided 1 point"]) {
      expect(screen.getByRole("radio", { name })).toBeInTheDocument();
    }
  });

  it("shows the open points, or the decided ones, in the order of the API", async () => {
    await shownWith(["rp-2", "rp-5"]);

    choose("Open");
    const open = titles();
    choose("Decided");
    const decided = titles();
    choose("All");

    expect(open).toEqual([TITLES[0], TITLES[2], TITLES[3], TITLES[5]]);
    expect(decided).toEqual([TITLES[1], TITLES[4]]);
    expect(titles()).toEqual(TITLES);
    expect(choices()).toEqual(["All 6 *", "Open 4", "Decided 2"]);
  });

  it("says in words that no point is decided yet, and has no such words under All", async () => {
    await shownWith();
    const underAll = screen.queryAllByText(NO_DECIDED).length;

    choose("Decided");

    expect(underAll).toBe(0);
    expect(screen.getByText(NO_DECIDED)).toBeVisible();
    expect(titles()).toEqual([]);
  });

  it("says in words that no point is open", async () => {
    await shownWith(REVIEW_POINTS.map(({ id }) => id));

    choose("Open");

    expect(screen.getByText(NO_OPEN)).toBeVisible();
    expect(titles()).toEqual([]);
  });

  it("keeps a note that is being written in a card it hides for a while", async () => {
    await shownWith();
    fireEvent.click(button(0, "Reject"));
    fireEvent.change(card(0).getByRole("textbox"), {
      target: { value: "Half a note" },
    });

    choose("Decided");
    const hidden = screen.queryAllByRole("textbox").length;
    choose("All");

    expect(hidden).toBe(0);
    expect(card(0).getByRole("textbox")).toHaveValue("Half a note");
  });
});

describe("the counts", () => {
  it("follow a decision at once and stay when it is saved", async () => {
    await shownWith();

    fireEvent.click(button(0, "Accept"));
    await wait();
    const atOnce = choices();
    await saved();

    expect(atOnce).toEqual(["All 6 *", "Open 5", "Decided 1"]);
    expect(choices()).toEqual(["All 6 *", "Open 5", "Decided 1"]);
  });

  it("go back when the save fails", async () => {
    const { mock } = await shownWith();
    mock.failNextSave();

    fireEvent.click(button(0, "Accept"));
    await wait();
    const atOnce = choices();
    await saved();

    expect(atOnce).toEqual(["All 6 *", "Open 5", "Decided 1"]);
    expect(choices()).toEqual(["All 6 *", "Open 6", "Decided 0"]);
  });

  it("follow an undo at once", async () => {
    await shownWith(["rp-1"]);

    fireEvent.click(button(0, "Undo"));
    await wait();

    expect(choices()).toEqual(["All 6 *", "Open 6", "Decided 0"]);
  });
});

describe("a point whose save is not settled", () => {
  it("stays while the save runs under a filter that would not show it, and leaves when the save has worked", async () => {
    const { mock } = await shownWith();
    mock.setSlow(true);
    fireEvent.click(button(0, "Accept"));
    await wait();

    choose("Open");
    const whileSaving = {
      titles: titles().length,
      first: state(0),
      saving: card(0).queryAllByText("Saving...").length,
    };
    await wait(MOCK_TIMING.slowAnswerMs);
    await wait(1);

    expect(whileSaving).toEqual({
      titles: 6,
      first: "Status: Accepted",
      saving: 1,
    });
    expect(titles()).toEqual(TITLES.slice(1));
  });

  it("stays after a failure under a filter that does not show it, until the message is closed", async () => {
    const { mock } = await shownWith(["rp-2"]);
    mock.setSlow(true);
    mock.failNextSave();
    fireEvent.click(button(0, "Accept"));
    await wait();

    choose("Decided");
    await wait(MOCK_TIMING.slowAnswerMs);
    await wait(1);
    const afterFailure = {
      titles: titles(),
      first: state(0),
      alerts: card(0).queryAllByRole("alert").length,
      counts: choices(),
    };
    const dismiss = button(0, "Dismiss");
    dismiss.focus();
    fireEvent.click(dismiss);
    await wait();

    expect(afterFailure).toEqual({
      titles: [TITLES[0], TITLES[1]],
      first: "Status: Open",
      alerts: 1,
      counts: ["All 6", "Open 5", "Decided 1 *"],
    });
    expect(titles()).toEqual([TITLES[1]]);
    expect(heading(0)).toHaveTextContent(TITLES[1]);
    expect(heading(0)).toHaveFocus();
  });
});

describe("the focus under a filter", () => {
  async function press(index: number, name: string) {
    const pressed = button(index, name);
    pressed.focus();
    fireEvent.click(pressed);
    await saved();
  }

  it("is on the next open point when the decided one leaves the open points", async () => {
    await shownWith();
    choose("Open");

    await press(0, "Accept");

    expect(titles()).toEqual(TITLES.slice(1));
    expect(heading(0)).toHaveTextContent(TITLES[1]);
    expect(heading(0)).toHaveFocus();
  });

  it("is on the words that no point is open when the last open point leaves", async () => {
    await shownWith(["rp-1", "rp-2", "rp-3", "rp-4", "rp-5"]);
    choose("Open");

    await press(0, "Accept");

    expect(titles()).toEqual([]);
    expect(screen.getByText(NO_OPEN)).toHaveFocus();
  });

  it("is on the next decided point when an undone one leaves the decided points", async () => {
    await shownWith(["rp-2", "rp-5"]);
    choose("Decided");

    await press(0, "Undo");

    expect(titles()).toEqual([TITLES[4]]);
    expect(heading(0)).toHaveFocus();
  });

  it("is on the words that no point is decided when the last decided point is undone", async () => {
    await shownWith(["rp-3"]);
    choose("Decided");

    await press(0, "Undo");

    expect(titles()).toEqual([]);
    expect(screen.getByText(NO_DECIDED)).toHaveFocus();
  });

  it("stays on a point that the filter still shows after its undo", async () => {
    await shownWith(["rp-3"]);

    await press(2, "Undo");

    expect(heading(2)).toHaveFocus();
  });

  it("is left where the user has moved it while the save was running", async () => {
    await shownWith();
    choose("Open");
    const accept = button(0, "Accept");
    accept.focus();
    fireEvent.click(accept);
    await wait();

    screen.getByRole("button", { name: "Sign out" }).focus();
    await saved();

    expect(titles()).toEqual(TITLES.slice(1));
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveFocus();
  });
});
