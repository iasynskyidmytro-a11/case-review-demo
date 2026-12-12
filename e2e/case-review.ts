import { expect, type Page, test } from "@playwright/test";
import { type Axe, decided, sidewaysScroll } from "./case-page";

const NOTE =
  "The client says it was paid on time through a clearing house. Receipt requested.";

// Leaves the demo as it found it, every point open and the filter on All:
// the checks that follow count on that.
export async function checkCaseReview(page: Page, axe: Axe): Promise<void> {
  const cards = page
    .getByRole("region", { name: "Review points" })
    .getByRole("listitem");
  const point = (index: number) => cards.nth(index);
  const title = (index: number) =>
    point(index).getByRole("heading", { level: 3 });
  const stateOf = (index: number, state: string) =>
    point(index).getByText(`Status: ${state}`, { exact: true });
  const progress = (text: string) => page.getByText(text, { exact: true });
  const filter = (name: string) => page.getByRole("radio", { name });
  const demoControls = page.getByRole("button", { name: "Demo controls" });
  const panel = page.getByRole("dialog", { name: "Demo controls" });
  const failNextSave = panel.getByRole("checkbox", { name: "Fail next save" });

  // The panel gives the focus back to its button a moment after it has
  // closed. A step that went on at once would have its own focus taken.
  const closeThePanel = async () => {
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(demoControls).toBeFocused();
  };

  // The keyboard and not a click: a browser such as Safari does not put the
  // focus on a button that is clicked, and the focus is what these steps
  // follow.
  const press = async (index: number, name: string) => {
    await point(index).getByRole("button", { name }).focus();
    await page.keyboard.press("Enter");
  };

  await test.step("Accept shows the decision, counts it, and moves the focus to the next open point", async () => {
    await press(0, "Accept");

    await expect(stateOf(0, "Accepted")).toBeVisible();
    await expect(point(0).getByRole("button", { name: "Undo" })).toBeVisible();
    await expect(title(1)).toBeFocused();
    await expect(progress("1 of 6 decided")).toBeVisible();
    expect(await decided(page)).toEqual(["rp-1"]);
  });

  await test.step("Reject opens a note, Escape closes it, and a note that is written is kept", async () => {
    const reject = point(1).getByRole("button", { name: "Reject" });
    const note = point(1).getByRole("textbox", { name: "Note (optional)" });

    await press(1, "Reject");
    await expect(note).toBeFocused();
    expect(await axe(page, "axe-case-note")).toEqual([]);
    await page.keyboard.type("Not this one");
    await page.keyboard.press("Escape");
    await expect(note).toBeHidden();
    await expect(reject).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(note).toHaveValue("");
    await page.keyboard.type(NOTE);
    await expect(
      point(1).getByText(`${String(NOTE.length)} of 500 characters`),
    ).toBeVisible();
    await press(1, "Reject");

    await expect(stateOf(1, "Rejected")).toBeVisible();
    await expect(point(1).getByText(NOTE)).toBeVisible();
    await expect(point(1).getByRole("button", { name: "Undo" })).toBeVisible();
    await expect(title(2)).toBeFocused();
    await expect(progress("2 of 6 decided")).toBeVisible();
  });

  await test.step("the filter is moved with the arrow keys, and counts its points", async () => {
    await filter("All 6").focus();

    await page.keyboard.press("ArrowRight");
    await expect(filter("Open 4")).toBeChecked();
    await expect(cards).toHaveCount(4);
    await page.keyboard.press("ArrowRight");
    await expect(filter("Decided 2")).toBeChecked();
    await expect(cards).toHaveCount(2);
    await expect(point(1).getByText(NOTE)).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");

    await expect(filter("All 6")).toBeChecked();
    await expect(cards).toHaveCount(6);
  });

  await test.step("the demo controls are used with the keyboard", async () => {
    await demoControls.focus();
    await page.keyboard.press("Enter");

    await expect(panel).toBeVisible();
    expect(await axe(page, "axe-case-demo-controls")).toEqual([]);
    await failNextSave.focus();
    await page.keyboard.press("Space");
    await expect(failNextSave).toBeChecked();

    await closeThePanel();
  });

  await test.step("a save that fails is taken back, and Try again saves it", async () => {
    await press(2, "Accept");

    await expect(point(2).getByRole("alert")).toContainText("was not saved.");
    await expect(stateOf(2, "Open")).toBeVisible();
    await expect(progress("2 of 6 decided")).toBeVisible();
    await expect(
      point(2).getByRole("button", { name: "Accept" }),
    ).toBeFocused();
    expect(await decided(page)).toEqual(["rp-1", "rp-2"]);
    expect(await axe(page, "axe-case-save-failed")).toEqual([]);

    await press(2, "Try again");

    await expect(stateOf(2, "Accepted")).toBeVisible();
    await expect(point(2).getByRole("button", { name: "Undo" })).toBeVisible();
    await expect(point(2).getByRole("alert")).toHaveCount(0);
    await expect(title(3)).toBeFocused();
    await expect(progress("3 of 6 decided")).toBeVisible();

    await demoControls.focus();
    await page.keyboard.press("Enter");
    await expect(failNextSave).not.toBeChecked();
    await closeThePanel();
  });

  await test.step("Undo opens the point again and keeps the focus on it", async () => {
    await press(0, "Undo");

    await expect(stateOf(0, "Open")).toBeVisible();
    await expect(
      point(0).getByRole("button", { name: "Accept" }),
    ).toBeVisible();
    await expect(title(0)).toBeFocused();
    await expect(progress("2 of 6 decided")).toBeVisible();
    expect(await decided(page)).toEqual(["rp-2", "rp-3"]);
  });

  await test.step("a reload keeps the decisions", async () => {
    await page.reload();

    await expect(cards).toHaveCount(6);
    await expect(stateOf(0, "Open")).toBeVisible();
    await expect(stateOf(1, "Rejected")).toBeVisible();
    await expect(point(1).getByText(NOTE)).toBeVisible();
    await expect(stateOf(2, "Accepted")).toBeVisible();
    await expect(progress("2 of 6 decided")).toBeVisible();
  });

  await test.step("nothing scrolls sideways with a note open, on a narrow screen and with the text at twice its size", async () => {
    await press(0, "Reject");
    await expect(point(0).getByRole("textbox")).toBeVisible();

    await page.setViewportSize({ width: 320, height: 720 });
    const narrow = await sidewaysScroll(page);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    const narrowAndLarge = await sidewaysScroll(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    const large = await sidewaysScroll(page);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
    await point(0).getByRole("textbox").focus();
    await page.keyboard.press("Escape");

    expect({ narrow, narrowAndLarge, large }).toEqual({
      narrow: 0,
      narrowAndLarge: 0,
      large: 0,
    });
    await expect(point(0).getByRole("textbox")).toBeHidden();
  });

  await test.step("Reset demo opens every point again", async () => {
    await demoControls.focus();
    await page.keyboard.press("Enter");
    await panel.getByRole("button", { name: "Reset demo" }).focus();
    await page.keyboard.press("Enter");

    await expect(panel.getByRole("status")).toHaveText("The demo was reset.");
    await closeThePanel();
    await expect(page.getByText("Status: Open", { exact: true })).toHaveCount(
      6,
    );
    await expect(progress("0 of 6 decided")).toBeVisible();
    expect(await decided(page)).toEqual([]);
  });

  await test.step("a filter that shows nothing says so", async () => {
    await filter("All 6").focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");

    await expect(filter("Decided 0")).toBeChecked();
    await expect(page.getByText("No decided points yet.")).toBeVisible();
    await expect(cards).toHaveCount(0);
    expect(await axe(page, "axe-case-filter-empty")).toEqual([]);

    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(filter("All 6")).toBeChecked();
    await expect(cards).toHaveCount(6);
  });
}
