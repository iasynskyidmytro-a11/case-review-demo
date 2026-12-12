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
  states,
} from "@/features/review-points/test-kit";
import { REVIEW_POINTS } from "@/lib/demo-data/fixtures";
import { wait, waitForTheMock } from "@/lib/mock-api/component-test-kit";
import { openMock, settled } from "@/lib/mock-api/test-kit";

const NOTE = { name: "Note (optional)" };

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

function said(): HTMLElement {
  return screen.getByRole("status");
}

describe("Accept", () => {
  it("is shown at once, with a word that it is being saved, and the pressed button stays inactive with the focus on it", async () => {
    const { storage } = await shown();
    const accept = button(0, "Accept");
    accept.focus();

    fireEvent.click(accept);
    await wait();

    expect(state(0)).toBe("Status: Accepted");
    expect(card(0).getByText("Saving...")).toBeVisible();
    expect(accept).toHaveAttribute("aria-disabled", "true");
    expect(button(0, "Reject")).toHaveAttribute("aria-disabled", "true");
    expect(accept).toHaveFocus();
    expect(storage.read().decisions).toEqual({});
  });

  it("is stored with no note, announced, and can be undone", async () => {
    const { storage } = await shown();

    fireEvent.click(button(0, "Accept"));
    await saved();

    const stored = storage.read().decisions["rp-1"];
    expect(stored).toMatchObject({ outcome: "accepted" });
    expect(stored).not.toHaveProperty("note");
    expect(state(0)).toBe("Status: Accepted");
    expect(card(0).queryByText("Saving...")).toBeNull();
    expect(button(0, "Undo")).toHaveAttribute("aria-disabled", "false");
    expect(card(0).queryByRole("button", { name: "Accept" })).toBeNull();
    expect(said()).toHaveTextContent(`Accepted: ${REVIEW_POINTS[0].title}`);
  });

  it("is there again after a reload", async () => {
    const first = render(page(openMock().api));
    await waitForTheMock();
    fireEvent.click(button(1, "Accept"));
    await saved();

    first.unmount();
    getQueryClient().clear();
    render(page(openMock().api));
    await waitForTheMock();

    expect(states().slice(0, 3)).toEqual([
      "Status: Open",
      "Status: Accepted",
      "Status: Open",
    ]);
  });
});

describe("Reject", () => {
  it("opens a note with the focus in it, shows the note at once and stores it without the spaces around it", async () => {
    const { storage } = await shown();

    fireEvent.click(button(0, "Reject"));
    const note = card(0).getByRole("textbox", NOTE);
    const empty = {
      focus: document.activeElement === note,
      count: card(0).getByText(/of 500 characters$/).textContent,
    };
    fireEvent.change(note, { target: { value: "  Receipt requested.  " } });
    const written = card(0).getByText(/of 500 characters$/).textContent;
    fireEvent.click(button(0, "Reject"));
    await wait();
    const reject = button(0, "Reject");
    const whileSaving = {
      state: state(0),
      note: card(0).getByText("Receipt requested.").tagName,
      form: card(0).queryAllByRole("textbox").length,
      focus: document.activeElement === reject,
      reject: reject.getAttribute("aria-disabled"),
    };
    await saved();

    expect(empty).toEqual({ focus: true, count: "0 of 500 characters" });
    expect(written).toBe("22 of 500 characters");
    expect(whileSaving).toEqual({
      state: "Status: Rejected",
      note: "DD",
      form: 0,
      focus: true,
      reject: "true",
    });
    expect(storage.read().decisions["rp-1"]).toMatchObject({
      outcome: "rejected",
      note: "Receipt requested.",
    });
    expect(button(0, "Undo")).toBeVisible();
    expect(said()).toHaveTextContent(`Rejected: ${REVIEW_POINTS[0].title}`);
    expect(heading(1)).toHaveFocus();
  });

  it.each([
    ["nothing was written", ""],
    ["only spaces were written", "   "],
  ])("sends no note when %s", async (_case, text) => {
    const { storage } = await shown();

    fireEvent.click(button(0, "Reject"));
    fireEvent.change(card(0).getByRole("textbox", NOTE), {
      target: { value: text },
    });
    fireEvent.click(button(0, "Reject"));
    await saved();

    const stored = storage.read().decisions["rp-1"];
    expect(stored).toMatchObject({ outcome: "rejected" });
    expect(stored).not.toHaveProperty("note");
    expect(card(0).queryByText("Note")).toBeNull();
  });

  it("takes 500 characters of a note and no more, an emoji counted as one", async () => {
    await shown();
    fireEvent.click(button(0, "Reject"));
    const note = card(0).getByRole("textbox", NOTE);

    fireEvent.change(note, { target: { value: `${"x".repeat(499)}😀😀` } });

    expect(note).toHaveValue(`${"x".repeat(499)}😀`);
    expect(card(0).getByText("500 of 500 characters")).toBeVisible();
  });

  it.each([
    [
      "Cancel",
      () => {
        fireEvent.click(button(0, "Cancel"));
      },
    ],
    [
      "Escape",
      () => {
        fireEvent.keyDown(card(0).getByRole("textbox", NOTE), {
          key: "Escape",
        });
      },
    ],
  ])(
    "closes the note on %s, gives the focus back to Reject and stores nothing",
    async (_way, close) => {
      const { storage } = await shown();
      fireEvent.click(button(0, "Reject"));
      fireEvent.change(card(0).getByRole("textbox", NOTE), {
        target: { value: "Not to be kept." },
      });

      close();
      await saved();

      expect(card(0).queryByRole("textbox")).toBeNull();
      expect(button(0, "Reject")).toHaveFocus();
      expect(button(0, "Reject")).toHaveAttribute("aria-disabled", "false");
      expect(state(0)).toBe("Status: Open");
      expect(storage.read().decisions).toEqual({});
    },
  );
});

describe("Undo", () => {
  it("opens the point at once, removes the stored decision, and puts the focus on the point", async () => {
    const { api, storage } = openMock();
    await settled(
      api.putReviewPointDecision("demo", "rp-1", {
        outcome: "rejected",
        note: "A note.",
      }),
    );
    render(page(api));
    await waitForTheMock();
    const undo = button(0, "Undo");
    undo.focus();

    fireEvent.click(undo);
    await wait();
    const whileSaving = {
      state: state(0),
      note: card(0).queryAllByText("A note.").length,
      undo: undo.getAttribute("aria-disabled"),
      focus: document.activeElement === undo,
    };
    await saved();

    expect(whileSaving).toEqual({
      state: "Status: Open",
      note: 0,
      undo: "true",
      focus: true,
    });
    expect(storage.read().decisions).toEqual({});
    expect(button(0, "Accept")).toHaveAttribute("aria-disabled", "false");
    expect(heading(0)).toHaveFocus();
    expect(said()).toHaveTextContent(`Open again: ${REVIEW_POINTS[0].title}`);
  });
});

describe("the focus after a decision that was saved", () => {
  async function shownWith(decided: string[]) {
    const kit = openMock();
    for (const pointId of decided) {
      await settled(
        kit.api.putReviewPointDecision("demo", pointId, {
          outcome: "accepted",
        }),
      );
    }
    render(page(kit.api, <button type="button">Sign out</button>));
    await waitForTheMock();
    return kit;
  }

  async function accept(index: number) {
    const pressed = button(index, "Accept");
    pressed.focus();
    fireEvent.click(pressed);
    await saved();
  }

  it("goes to the heading of the next open point, past a decided one", async () => {
    await shownWith(["rp-2"]);

    await accept(0);

    expect(heading(2)).toHaveFocus();
  });

  it("goes to the first open point above when none is open below", async () => {
    await shownWith(["rp-1", "rp-5"]);

    await accept(5);

    expect(heading(1)).toHaveFocus();
  });

  it("stays on the point when no other point is open", async () => {
    await shownWith(["rp-1", "rp-2", "rp-3", "rp-5", "rp-6"]);

    await accept(3);

    expect(heading(3)).toHaveFocus();
  });

  it("does not go past a point whose save is still running", async () => {
    const { mock } = await shownWith([]);
    mock.setSlow(true);
    fireEvent.click(button(1, "Accept"));
    await wait(1000);
    mock.setSlow(false);

    await accept(0);

    expect(state(1)).toBe("Status: Accepted");
    expect(card(1).getByText("Saving...")).toBeVisible();
    expect(heading(2)).toHaveFocus();
  });

  it("is left where the user has moved it while the save was running", async () => {
    await shownWith([]);
    const pressed = button(0, "Accept");
    pressed.focus();
    fireEvent.click(pressed);
    await wait();

    screen.getByRole("button", { name: "Sign out" }).focus();
    await saved();

    expect(state(0)).toBe("Status: Accepted");
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveFocus();
  });
});
