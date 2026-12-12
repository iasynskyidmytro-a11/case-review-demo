// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import { QueryProvider } from "@/app/cases/query-provider";
import { DemoControls } from "@/features/demo-controls/demo-controls";
import { ApiClientProvider } from "@/lib/api/provider";
import { wait, waitForTheMock } from "@/lib/mock-api/component-test-kit";
import { MockSwitchesProvider } from "@/lib/mock-api/switches";
import {
  eventsOf,
  OTHER_QUESTION_ID,
  openMock,
  QUESTION_ID,
  settled,
} from "@/lib/mock-api/test-kit";

const DEMO_CONTROLS = { name: "Demo controls" };
const RESET = { name: "Reset demo" };
const SLOW = { name: "Slow requests" };
const FAIL = { name: "Fail next save" };
const FAIL_ANSWER = { name: "Fail next answer" };
const NOT_RESET = "The demo could not be reset. Try again.";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

type Kit = ReturnType<typeof openMock>;

function page({ api, mock }: Kit) {
  return (
    <QueryProvider>
      <ApiClientProvider client={api}>
        <MockSwitchesProvider source={{ peek: () => mock, open: () => mock }}>
          <DemoControls />
        </MockSwitchesProvider>
      </ApiClientProvider>
    </QueryProvider>
  );
}

function opened(): Kit {
  const kit = openMock();
  render(page(kit));
  fireEvent.click(screen.getByRole("button", DEMO_CONTROLS));
  return kit;
}

function panel() {
  return within(screen.getByRole("dialog", DEMO_CONTROLS));
}

function isOn(name: { name: string }): boolean {
  return panel().getByRole<HTMLInputElement>("checkbox", name).checked;
}

function saidOutsideThePanel(): string | null {
  return screen.getAllByRole("status", { hidden: true })[0].textContent;
}

function refuseTheStorage() {
  return vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("The storage is full.", "QuotaExceededError");
  });
}

it("is not there when no mock answers the page", () => {
  const { api } = openMock();

  render(
    <QueryProvider>
      <ApiClientProvider client={api}>
        <DemoControls />
      </ApiClientProvider>
    </QueryProvider>,
  );

  expect(screen.queryByRole("button", DEMO_CONTROLS)).toBeNull();
});

describe("the panel", () => {
  it("says what each of its four controls is for", () => {
    opened();

    expect(panel().getByRole("button", RESET)).toHaveAccessibleDescription(
      /Every decision and every chat message of this demo is lost\./,
    );
    expect(panel().getByRole("checkbox", SLOW)).toHaveAccessibleDescription(
      /Every answer takes two seconds/,
    );
    expect(panel().getByRole("checkbox", FAIL)).toHaveAccessibleDescription(
      /The next Accept, Reject or Undo fails once/,
    );
    expect(
      panel().getByRole("checkbox", FAIL_ANSWER),
    ).toHaveAccessibleDescription(/The next chat answer fails once/);
  });

  it("opens, is used and closes with the keyboard, and gives the focus back to its button", async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    const kit = openMock();
    render(page(kit));

    await user.tab();
    await user.keyboard("{Enter}");
    const whenOpen = {
      name: screen.getByRole("dialog", DEMO_CONTROLS).tagName,
      focusInside: screen
        .getByRole("dialog", DEMO_CONTROLS)
        .contains(document.activeElement),
    };
    panel().getByRole("checkbox", SLOW).focus();
    await user.keyboard(" ");
    const slow = kit.mock.switches().slow;
    await user.keyboard("{Escape}");

    expect(whenOpen).toEqual({ name: "DIV", focusInside: true });
    expect(slow).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", DEMO_CONTROLS)).toHaveFocus();
  });
});

describe("the switches", () => {
  it("turn the slow answers of the mock on and off, and show what the mock does", () => {
    const { mock } = opened();
    const slow = panel().getByRole("checkbox", SLOW);
    const atTheStart = isOn(SLOW);

    fireEvent.click(slow);
    const on = { shown: isOn(SLOW), mock: mock.switches().slow };
    fireEvent.click(slow);

    expect(atTheStart).toBe(false);
    expect(on).toEqual({ shown: true, mock: true });
    expect(slow).not.toBeChecked();
    expect(mock.switches().slow).toBe(false);
  });

  it("show a failure of the next save that waits, turn it off when it has happened, and let it be taken back", async () => {
    const { api, mock } = opened();
    const fail = panel().getByRole("checkbox", FAIL);

    fireEvent.click(fail);
    const waiting = {
      shown: isOn(FAIL),
      mock: mock.switches().failsNextSave,
    };
    const failed = await settled(
      api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
    );
    await wait();
    const afterTheFailure = isOn(FAIL);
    fireEvent.click(fail);
    fireEvent.click(fail);
    const worked = await settled(
      api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
    );

    expect(waiting).toEqual({ shown: true, mock: true });
    expect(failed.status).toBe(500);
    expect(afterTheFailure).toBe(false);
    expect(worked.status).toBe(200);
  });

  it("show a failure of the next answer that waits, turn it off when that answer has started, and let it be taken back", async () => {
    const { api, mock } = opened();
    const fail = panel().getByRole("checkbox", FAIL_ANSWER);
    const lastEventOf = async (id: string) => {
      const sent = await settled(
        api.sendChatMessage("demo", { id, text: "Why is it flagged?" }),
      );
      if (sent.status !== 200) throw new Error("A stream was expected.");
      return (await eventsOf(sent.stream)).at(-1)?.type;
    };

    fireEvent.click(fail);
    const waiting = {
      shown: isOn(FAIL_ANSWER),
      mock: mock.switches().failsNextAnswer,
      save: isOn(FAIL),
    };
    const failed = await lastEventOf(QUESTION_ID);
    await wait();
    const afterTheFailure = isOn(FAIL_ANSWER);
    fireEvent.click(fail);
    fireEvent.click(fail);
    const worked = await lastEventOf(OTHER_QUESTION_ID);

    expect(waiting).toEqual({ shown: true, mock: true, save: false });
    expect(failed).toBe("error");
    expect(afterTheFailure).toBe(false);
    expect(worked).toBe("done");
  });

  it("show what was turned on before the panel was opened", () => {
    const kit = openMock();
    kit.mock.setSlow(true);
    kit.mock.failNextSave();
    kit.mock.failNextAnswer();
    render(page(kit));

    fireEvent.click(screen.getByRole("button", DEMO_CONTROLS));

    expect(panel().getByRole("checkbox", SLOW)).toBeChecked();
    expect(panel().getByRole("checkbox", FAIL)).toBeChecked();
    expect(panel().getByRole("checkbox", FAIL_ANSWER)).toBeChecked();
  });
});

describe("Reset demo", () => {
  it("says that it is running, keeps its button inactive with the focus on it, sends one request, and says when it is done", async () => {
    const kit = openMock();
    await settled(
      kit.api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
    );
    const asked = vi.spyOn(kit.api, "resetDemo");
    render(page(kit));
    fireEvent.click(screen.getByRole("button", DEMO_CONTROLS));
    const reset = panel().getByRole("button", RESET);
    reset.focus();

    fireEvent.click(reset);
    fireEvent.click(reset);
    await wait();
    const whileRunning = {
      said: panel().getByRole("status").textContent,
      button: reset.getAttribute("aria-disabled"),
      focus: document.activeElement === reset,
    };
    await waitForTheMock();

    expect(whileRunning).toEqual({
      said: "Resetting...",
      button: "true",
      focus: true,
    });
    expect(asked).toHaveBeenCalledTimes(1);
    expect(panel().getByRole("status")).toHaveTextContent(
      "The demo was reset.",
    );
    expect(reset).toHaveAttribute("aria-disabled", "false");
    expect(reset).toHaveFocus();
    expect(kit.storage.read().decisions).toEqual({});
    expect(panel().queryByRole("alert")).toBeNull();
    expect(saidOutsideThePanel()).toBe("");
  });

  it("says when it could not be done, and works on the next press", async () => {
    const kit = openMock();
    await settled(
      kit.api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
    );
    render(page(kit));
    fireEvent.click(screen.getByRole("button", DEMO_CONTROLS));
    const reset = panel().getByRole("button", RESET);
    const refused = refuseTheStorage();

    fireEvent.click(reset);
    await waitForTheMock();
    const afterTheFailure = {
      alert: panel().getByRole("alert").textContent,
      said: panel().getByRole("status").textContent,
      button: reset.getAttribute("aria-disabled"),
      stored: Object.keys(kit.storage.read().decisions),
    };
    refused.mockRestore();
    fireEvent.click(reset);
    await wait();
    const alertsWhileRunning = panel().queryAllByRole("alert").length;
    await waitForTheMock();

    expect(afterTheFailure).toEqual({
      alert: NOT_RESET,
      said: "",
      button: "false",
      stored: ["rp-1"],
    });
    expect(alertsWhileRunning).toBe(0);
    expect(panel().getByRole("status")).toHaveTextContent(
      "The demo was reset.",
    );
    expect(kit.storage.read().decisions).toEqual({});
  });

  it("does not keep its last word when the panel is opened again", async () => {
    opened();
    fireEvent.click(panel().getByRole("button", RESET));
    await waitForTheMock();
    const said = panel().getByRole("status").textContent;

    fireEvent.click(panel().getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", DEMO_CONTROLS));

    expect(said).toBe("The demo was reset.");
    expect(panel().getByRole("status")).toHaveTextContent("");
  });

  describe("when it ends after the panel was closed", () => {
    function decidedAndOpened() {
      return settled(
        openMock().api.putReviewPointDecision("demo", "rp-1", {
          outcome: "accepted",
        }),
      ).then(() => opened());
    }

    function resetAndLeave() {
      fireEvent.click(panel().getByRole("button", RESET));
      fireEvent.click(panel().getByRole("button", { name: "Close" }));
    }

    function closed() {
      return {
        panels: screen.queryAllByRole("dialog").length,
        said: saidOutsideThePanel(),
      };
    }

    it("is said outside the panel, and shown when the panel is opened again", async () => {
      const kit = await decidedAndOpened();

      resetAndLeave();
      await wait();
      const whileRunning = closed();
      await waitForTheMock();
      const whenDone = closed();
      fireEvent.click(screen.getByRole("button", DEMO_CONTROLS));

      expect(whileRunning).toEqual({ panels: 0, said: "" });
      expect(whenDone).toEqual({ panels: 0, said: "The demo was reset." });
      expect(panel().getByRole("status")).toHaveTextContent(
        "The demo was reset.",
      );
      expect(saidOutsideThePanel()).toBe("");
      expect(kit.storage.read().decisions).toEqual({});
    });

    it("is said outside the panel when it could not be done, and shown with its message when the panel is opened again", async () => {
      const kit = await decidedAndOpened();
      const refused = refuseTheStorage();

      resetAndLeave();
      await waitForTheMock();
      refused.mockRestore();
      const whenFailed = closed();
      fireEvent.click(screen.getByRole("button", DEMO_CONTROLS));

      expect(whenFailed).toEqual({
        panels: 0,
        said: "The demo could not be reset.",
      });
      expect(panel().getByRole("alert")).toHaveTextContent(NOT_RESET);
      expect(panel().getByRole("button", RESET)).toHaveAttribute(
        "aria-disabled",
        "false",
      );
      expect(saidOutsideThePanel()).toBe("");
      expect(Object.keys(kit.storage.read().decisions)).toEqual(["rp-1"]);
    });
  });
});
