// @vitest-environment jsdom
import {
  type BoundFunctions,
  fireEvent,
  type queries,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import { QueryProvider } from "@/app/cases/query-provider";
import { DemoControls } from "@/features/demo-controls/demo-controls";
import { ReviewPoints } from "@/features/review-points/review-points";
import { ReviewProgress } from "@/features/review-points/review-progress";
import {
  button,
  card,
  saved,
  state,
  states,
} from "@/features/review-points/test-kit";
import { ApiClientProvider } from "@/lib/api/provider";
import { wait, waitForTheMock } from "@/lib/mock-api/component-test-kit";
import { MOCK_TIMING } from "@/lib/mock-api/mock-api";
import { MockSwitchesProvider } from "@/lib/mock-api/switches";
import { openMock } from "@/lib/mock-api/test-kit";

const DEMO_CONTROLS = { name: "Demo controls" };
const ALL_OPEN = Array<string>(6).fill("Status: Open");

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

async function shown() {
  const kit = openMock();
  render(
    <QueryProvider>
      <ApiClientProvider client={kit.api}>
        <MockSwitchesProvider
          source={{ peek: () => kit.mock, open: () => kit.mock }}
        >
          <DemoControls />
          <ReviewProgress caseId="demo" />
          <ReviewPoints caseId="demo" />
        </MockSwitchesProvider>
      </ApiClientProvider>
    </QueryProvider>,
  );
  await waitForTheMock();
  return kit;
}

// While the panel is open the rest of the page is out of reach, so a test
// looks at the page after it has closed the panel.
function inThePanel<T>(look: (panel: BoundFunctions<typeof queries>) => T): T {
  fireEvent.click(screen.getByRole("button", DEMO_CONTROLS));
  const found = look(within(screen.getByRole("dialog", DEMO_CONTROLS)));
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  return found;
}

function turn(name: string) {
  inThePanel((panel) => {
    fireEvent.click(panel.getByRole("checkbox", { name }));
  });
}

function isOn(name: string): boolean {
  return inThePanel(
    (panel) => panel.getByRole<HTMLInputElement>("checkbox", { name }).checked,
  );
}

// The reset answers, then the list is asked for again and answers.
async function reset(answerMs: number = MOCK_TIMING.answerMs) {
  fireEvent.click(screen.getByRole("button", DEMO_CONTROLS));
  fireEvent.click(screen.getByRole("button", { name: "Reset demo" }));
  await wait(answerMs);
  await wait(1);
  await wait(answerMs);
  await wait(1);
  await wait(1);
  const said = screen.getByRole("status", { hidden: false }).textContent;
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  return said;
}

function progress(): string | null {
  return screen.getByText(/of \d+ decided$/, { selector: "p" }).textContent;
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

describe("Reset demo", () => {
  it("opens every point again and takes the progress back, and keeps the filter and the switches", async () => {
    const { storage, mock } = await shown();
    fireEvent.click(button(0, "Accept"));
    await saved();
    fireEvent.click(button(1, "Reject"));
    fireEvent.click(button(1, "Reject"));
    await saved();
    fireEvent.click(screen.getByRole("radio", { name: /^Decided / }));
    turn("Slow requests");
    const before = { progress: progress(), choices: choices() };

    const said = await reset(MOCK_TIMING.slowAnswerMs);

    expect(before).toEqual({
      progress: "2 of 6 decided",
      choices: ["All 6", "Open 4", "Decided 2 *"],
    });
    expect(said).toBe("The demo was reset.");
    expect(storage.read().decisions).toEqual({});
    expect(progress()).toBe("0 of 6 decided");
    expect(choices()).toEqual(["All 6", "Open 6", "Decided 0 *"]);
    expect(screen.getByText("No decided points yet.")).toBeVisible();
    expect(mock.switches().slow).toBe(true);
    expect(isOn("Slow requests")).toBe(true);
  });

  it("cancels a save that is running with no error, and no answer that comes late brings the decision back", async () => {
    const { storage, mock } = await shown();
    mock.setSlow(true);
    fireEvent.click(button(0, "Accept"));
    await wait();
    const whileSaving = state(0);

    await reset(MOCK_TIMING.slowAnswerMs);
    const afterReset = {
      states: states(),
      alerts: screen.queryAllByRole("alert").length,
      saving: screen.queryAllByText("Saving...").length,
      progress: progress(),
    };
    await wait(3 * MOCK_TIMING.slowAnswerMs);

    expect(whileSaving).toBe("Status: Accepted");
    expect(afterReset).toEqual({
      states: ALL_OPEN,
      alerts: 0,
      saving: 0,
      progress: "0 of 6 decided",
    });
    expect(states()).toEqual(ALL_OPEN);
    expect(storage.read().decisions).toEqual({});
    expect(button(0, "Accept")).toHaveAttribute("aria-disabled", "false");
  });

  it("is not undone by the answer to a request for the list that was sent before it", async () => {
    const { mock } = await shown();
    fireEvent.click(button(0, "Accept"));
    await saved();
    mock.setSlow(true);
    void getQueryClient().invalidateQueries();
    await wait();

    await reset(MOCK_TIMING.slowAnswerMs);
    await wait(3 * MOCK_TIMING.slowAnswerMs);

    expect(states()).toEqual(ALL_OPEN);
    expect(progress()).toBe("0 of 6 decided");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("clears the message of a failed save with its Try again, and a note that is being written", async () => {
    const { mock } = await shown();
    mock.failNextSave();
    fireEvent.click(button(0, "Accept"));
    await saved();
    fireEvent.click(button(1, "Reject"));
    fireEvent.change(card(1).getByRole("textbox"), {
      target: { value: "Half a note" },
    });
    const before = {
      alerts: screen.queryAllByRole("alert").length,
      tryAgain: screen.queryAllByRole("button", { name: "Try again" }).length,
      notes: screen.queryAllByRole("textbox").length,
    };

    await reset();

    expect(before).toEqual({ alerts: 1, tryAgain: 1, notes: 1 });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(states()).toEqual(ALL_OPEN);
    expect(button(1, "Reject")).toHaveAttribute("aria-disabled", "false");
  });

  it("has cleared a note that is being written also when it could not be done, and keeps the decisions", async () => {
    await shown();
    fireEvent.click(button(0, "Accept"));
    await saved();
    fireEvent.click(button(1, "Reject"));
    fireEvent.change(card(1).getByRole("textbox"), {
      target: { value: "Half a note" },
    });
    const refused = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("The storage is full.", "QuotaExceededError");
      });

    fireEvent.click(screen.getByRole("button", DEMO_CONTROLS));
    fireEvent.click(screen.getByRole("button", { name: "Reset demo" }));
    await waitForTheMock();
    refused.mockRestore();
    const said = screen.getByRole("alert").textContent;
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(said).toBe("The demo could not be reset. Try again.");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(state(0)).toBe("Status: Accepted");
    expect(progress()).toBe("1 of 6 decided");
    expect(button(1, "Reject")).toHaveAttribute("aria-disabled", "false");
  });
});

describe("a save that is started while a reset is still running", () => {
  const SLOW = MOCK_TIMING.slowAnswerMs;

  // The reset is sent and its panel is closed at once. With slow requests
  // the reset answers after two seconds, and the list, which is then asked
  // for again, after four.
  async function resetAndLeave() {
    fireEvent.click(screen.getByRole("button", DEMO_CONTROLS));
    fireEvent.click(screen.getByRole("button", { name: "Reset demo" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await wait();
  }

  function saving(index: number): number {
    return card(index).queryAllByText("Saving...").length;
  }

  it("keeps saving through the end of the reset, takes no second press, and agrees with the progress", async () => {
    const { api, mock, storage } = await shown();
    mock.setSlow(true);
    const saves = vi.spyOn(api, "putReviewPointDecision");
    await resetAndLeave();
    await wait(SLOW + 500);

    fireEvent.click(button(0, "Accept"));
    await wait();
    const atOnce = { state: state(0), saving: saving(0), progress: progress() };
    await wait(SLOW - 400);
    const afterTheReset = {
      state: state(0),
      saving: saving(0),
      progress: progress(),
      accept: button(0, "Accept").getAttribute("aria-disabled"),
    };
    fireEvent.click(button(0, "Accept"));
    await wait(SLOW);
    await wait(1);

    expect(atOnce).toEqual({
      state: "Status: Accepted",
      saving: 1,
      progress: "1 of 6 decided",
    });
    expect(afterTheReset).toEqual({
      state: "Status: Accepted",
      saving: 1,
      progress: "1 of 6 decided",
      accept: "true",
    });
    expect(saves).toHaveBeenCalledTimes(1);
    expect(state(0)).toBe("Status: Accepted");
    expect(saving(0)).toBe(0);
    expect(progress()).toBe("1 of 6 decided");
    expect(Object.keys(storage.read().decisions)).toEqual(["rp-1"]);
  });

  it("shows its failure on the card", async () => {
    const { mock, storage } = await shown();
    mock.setSlow(true);
    await resetAndLeave();
    await wait(SLOW + 500);
    mock.failNextSave();

    fireEvent.click(button(0, "Accept"));
    await wait(SLOW + 500);
    await wait(1);

    expect(state(0)).toBe("Status: Open");
    expect(card(0).getByRole("alert")).toHaveTextContent(/was not saved\.$/);
    expect(button(0, "Try again")).toBeVisible();
    expect(progress()).toBe("0 of 6 decided");
    expect(storage.read().decisions).toEqual({});
  });

  it("is not disturbed by an earlier save of the same point that the reset cancelled", async () => {
    const { api, mock, storage } = await shown();
    mock.setSlow(true);
    const saves = vi.spyOn(api, "putReviewPointDecision");
    fireEvent.click(button(0, "Accept"));
    await wait(500);
    await resetAndLeave();
    const cancelled = {
      state: state(0),
      saving: saving(0),
      progress: progress(),
    };

    fireEvent.click(button(0, "Accept"));
    await wait();
    const atOnce = { state: state(0), saving: saving(0), progress: progress() };
    await wait(3 * SLOW);
    await wait(1);

    expect(cancelled).toEqual({
      state: "Status: Open",
      saving: 0,
      progress: "0 of 6 decided",
    });
    expect(atOnce).toEqual({
      state: "Status: Accepted",
      saving: 1,
      progress: "1 of 6 decided",
    });
    expect(saves).toHaveBeenCalledTimes(2);
    expect(state(0)).toBe("Status: Accepted");
    expect(saving(0)).toBe(0);
    expect(progress()).toBe("1 of 6 decided");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(Object.keys(storage.read().decisions)).toEqual(["rp-1"]);
  });

  it("is kept, and the reset is still done, when it works while the list is asked for again", async () => {
    const { mock, storage } = await shown();
    fireEvent.click(button(1, "Accept"));
    await saved();
    mock.setSlow(true);
    await resetAndLeave();
    await wait(1000);

    fireEvent.click(button(0, "Accept"));
    await wait(3 * SLOW);
    await wait(1);

    expect(states().slice(0, 3)).toEqual([
      "Status: Accepted",
      "Status: Open",
      "Status: Open",
    ]);
    expect(progress()).toBe("1 of 6 decided");
    expect(Object.keys(storage.read().decisions)).toEqual(["rp-1"]);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("Slow requests", () => {
  it("make a save take two seconds, and the usual time again when they are turned off", async () => {
    await shown();
    turn("Slow requests");

    fireEvent.click(button(0, "Accept"));
    await wait(MOCK_TIMING.slowAnswerMs - 1);
    const justBefore = card(0).queryAllByText("Saving...").length;
    await wait(1);
    await wait(1);
    await wait(1);
    const slow = card(0).queryAllByText("Saving...").length;
    turn("Slow requests");
    fireEvent.click(button(1, "Accept"));
    await saved();

    expect(justBefore).toBe(1);
    expect(slow).toBe(0);
    expect(states().slice(0, 2)).toEqual([
      "Status: Accepted",
      "Status: Accepted",
    ]);
    expect(card(1).queryByText("Saving...")).toBeNull();
  });
});

describe("Fail next save", () => {
  it("fails one save, which takes the card, the counts and the progress back, and turns itself off", async () => {
    const { storage } = await shown();
    turn("Fail next save");
    const waiting = isOn("Fail next save");

    fireEvent.click(button(0, "Accept"));
    await wait();
    const atOnce = { state: state(0), progress: progress() };
    await saved();
    const afterFailure = {
      state: state(0),
      progress: progress(),
      choices: choices(),
      alert: card(0).getByRole("alert").textContent,
      on: isOn("Fail next save"),
    };
    fireEvent.click(button(0, "Try again"));
    await saved();

    expect(waiting).toBe(true);
    expect(atOnce).toEqual({
      state: "Status: Accepted",
      progress: "1 of 6 decided",
    });
    expect(afterFailure).toMatchObject({
      state: "Status: Open",
      progress: "0 of 6 decided",
      choices: ["All 6 *", "Open 6", "Decided 0"],
      on: false,
    });
    expect(afterFailure.alert).toMatch(/was not saved\.$/);
    expect(state(0)).toBe("Status: Accepted");
    expect(progress()).toBe("1 of 6 decided");
    expect(storage.read().decisions["rp-1"]).toMatchObject({
      outcome: "accepted",
    });
  });

  it("fails an undo as well, once", async () => {
    await shown();
    fireEvent.click(button(0, "Accept"));
    await saved();
    turn("Fail next save");

    fireEvent.click(button(0, "Undo"));
    await saved();
    const afterFailure = state(0);
    fireEvent.click(button(0, "Try again"));
    await saved();

    expect(afterFailure).toBe("Status: Accepted");
    expect(state(0)).toBe("Status: Open");
    expect(isOn("Fail next save")).toBe(false);
  });
});
