// @vitest-environment jsdom
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CaseWorkspace } from "@/app/cases/case-workspace";
import { InPaneHeader } from "@/components/ui/pane-header";

const REVIEW_POINTS = { name: "Review points" };
const CHAT = { name: "Chat" };
const OPEN_CHAT = { name: "Open chat" };

// jsdom has no `matchMedia`. This one answers the one question the
// workspace asks, and tells it when the answer changes.
function screenThatIs(width: "wide" | "narrow") {
  let wide = width === "wide";
  const asked = new Set<string>();
  const listeners = new Set<() => void>();
  vi.stubGlobal("matchMedia", (query: string) => {
    asked.add(query);
    return {
      get matches() {
        return wide;
      },
      addEventListener: (_event: string, listener: () => void) => {
        listeners.add(listener);
      },
      removeEventListener: (_event: string, listener: () => void) => {
        listeners.delete(listener);
      },
    };
  });
  return {
    asked,
    become(next: "wide" | "narrow") {
      wide = next === "wide";
      act(() => {
        for (const listener of listeners) listener();
      });
    },
  };
}

function show() {
  return render(
    <>
      <button type="button">Sign out</button>
      <CaseWorkspace
        reviewPoints={<p>The review points</p>}
        chat={<p>The chat</p>}
      />
    </>,
  );
}

it("shows the review points and the chat as two named parts of a wide screen", () => {
  const { asked } = screenThatIs("wide");
  show();

  expect([...asked]).toEqual(["(min-width: 64rem)"]);
  expect(
    within(screen.getByRole("region", REVIEW_POINTS)).getByText(
      "The review points",
    ),
  ).toBeVisible();
  expect(
    within(screen.getByRole("region", CHAT)).getByText("The chat"),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("puts a control of the review points into the row of their heading, and keeps it in the region", () => {
  screenThatIs("wide");
  render(
    <CaseWorkspace
      reviewPoints={
        <>
          <InPaneHeader>
            <button type="button">A filter</button>
          </InPaneHeader>
          <p>The review points</p>
        </>
      }
      chat={<p>The chat</p>}
    />,
  );

  const region = screen.getByRole("region", REVIEW_POINTS);
  const control = within(region).getByRole("button", { name: "A filter" });
  const heading = within(region).getByRole("heading", { level: 2 });

  expect(heading.parentElement?.contains(control)).toBe(true);
  expect(
    screen.getByText("The review points").parentElement?.contains(control),
  ).toBe(false);
  expect(
    within(screen.getByRole("region", CHAT)).queryByRole("button"),
  ).toBeNull();
});

it("keeps the chat out of a narrow screen until its panel is opened", () => {
  screenThatIs("narrow");
  show();

  expect(screen.getByRole("region", REVIEW_POINTS)).toBeVisible();
  expect(screen.queryByRole("region", CHAT)).toBeNull();
  expect(screen.queryByText("The chat")).toBeNull();
  expect(screen.getByRole("button", OPEN_CHAT)).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});

it("opens the chat as a panel with the keyboard, keeps the focus in it, and gives the focus back at Escape", async () => {
  screenThatIs("narrow");
  const user = userEvent.setup();
  show();

  await user.tab();
  await user.tab();
  const onTheWay = document.activeElement;
  await user.keyboard("{Enter}");

  const panel = screen.getByRole("dialog", CHAT);
  const close = within(panel).getByRole("button", { name: "Close" });
  expect(onTheWay).toBe(screen.getByText("Open chat"));
  expect(within(panel).getByText("The chat")).toBeVisible();
  expect(panel).not.toHaveAttribute("aria-describedby");
  expect(close).toHaveFocus();
  expect(screen.queryByRole("region", REVIEW_POINTS)).toBeNull();
  expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();

  await user.tab();
  const afterTab = document.activeElement;
  await user.tab({ shift: true });
  const afterShiftTab = document.activeElement;
  await user.keyboard("{Escape}");

  expect(afterTab).toBe(close);
  expect(afterShiftTab).toBe(close);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByText("The chat")).toBeNull();
  expect(screen.getByRole("button", OPEN_CHAT)).toHaveFocus();
  expect(screen.getByRole("region", REVIEW_POINTS)).toBeVisible();
  expect(screen.getByRole("button", { name: "Sign out" })).toBeVisible();
});

it("closes the panel with its own button, with the focus back on the button that opened it", async () => {
  screenThatIs("narrow");
  const user = userEvent.setup();
  show();

  await user.click(screen.getByRole("button", OPEN_CHAT));
  await user.click(screen.getByRole("button", { name: "Close" }));

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("button", OPEN_CHAT)).toHaveFocus();
});

it("moves the chat from the panel to a column when the screen gets wide, and leaves the panel closed when it is narrow again", async () => {
  const window = screenThatIs("narrow");
  const user = userEvent.setup();
  show();
  await user.click(screen.getByRole("button", OPEN_CHAT));

  window.become("wide");
  const whenWide = {
    panels: screen.queryAllByRole("dialog").length,
    chats: screen.getAllByText("The chat").length,
    column: screen.queryAllByRole("region", CHAT).length,
    reviewPoints: screen.queryAllByRole("region", REVIEW_POINTS).length,
  };
  window.become("narrow");

  expect(whenWide).toEqual({ panels: 0, chats: 1, column: 1, reviewPoints: 1 });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByText("The chat")).toBeNull();
  expect(screen.getByRole("region", REVIEW_POINTS)).toBeVisible();
});
