import { type Browser, expect, type Page, test } from "@playwright/test";
import { type Axe, focusIsShown, sidewaysScrollWhenNarrow } from "./case-page";

const CASE = "/cases/demo";

function caseHeading(page: Page) {
  return page.getByRole("heading", { level: 1, name: "Demo Joinery Pty Ltd" });
}

// The amount of a review point is formatted while its card is drawn. That
// fails until the test puts a word into the name of the window.
async function failToDrawTheCards(tab: Page): Promise<void> {
  await tab.addInitScript(() => {
    const own = Object.getOwnPropertyDescriptor(
      Intl.NumberFormat.prototype,
      "format",
    );
    Object.defineProperty(Intl.NumberFormat.prototype, "format", {
      configurable: true,
      get(this: Intl.NumberFormat) {
        if (window.name !== "cards-can-be-drawn") {
          throw new Error("A failure planted by the test.");
        }
        return own?.get?.call(this) as Intl.NumberFormat["format"];
      },
    });
  });
}

// For a page that is already shown: the next card that is drawn fails.
export function failTheNextDrawing(tab: Page): Promise<void> {
  return tab.evaluate(() => {
    Object.defineProperty(Intl.NumberFormat.prototype, "format", {
      configurable: true,
      get() {
        throw new Error("A failure planted by the test.");
      },
    });
  });
}

// Each step has a tab of its own: a page that fails and an address with no
// page both write an error to the console, and the page of the flows has to
// stay free of them.
export async function checkCaseErrors(
  page: Page,
  browser: Browser,
  baseURL: string | undefined,
  axe: Axe,
): Promise<void> {
  const context = page.context();

  await test.step("a case id that does not exist shows the not-found page, which leads back to the case", async () => {
    const tab = await context.newPage();
    const link = tab.getByRole("link", { name: "Go to the demo case" });

    const response = await tab.goto("/cases/no-such-case");

    expect(response?.status()).toBe(404);
    await expect(tab).toHaveTitle("Page not found - Case Review Demo");
    await expect(
      tab.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeVisible();
    expect(await axe(tab, "axe-case-not-found")).toEqual([]);

    await link.focus();
    await tab.keyboard.press("Enter");

    await expect(tab).toHaveURL(CASE);
    await expect(caseHeading(tab)).toBeVisible();
    await tab.close();
  });

  await test.step("a page that fails while it is drawn shows the error page, and 'Try again' brings the case back", async () => {
    const tab = await context.newPage();
    await failToDrawTheCards(tab);
    const failed = tab.getByRole("heading", {
      level: 1,
      name: "Something went wrong",
    });
    // Next.js keeps an alert of its own in every page, for its route changes.
    const alert = tab
      .getByRole("alert")
      .filter({ hasText: "This page could not be shown. Try again." });
    const tryAgain = tab.getByRole("button", { name: "Try again" });

    await tab.goto(CASE);

    await expect(failed).toBeVisible();
    await expect(failed).toBeFocused();
    await expect(alert).toBeVisible();
    await expect(caseHeading(tab)).toBeHidden();
    await expect(tab.getByText("planted by the test")).toHaveCount(0);
    await expect(tab.getByRole("button", { name: "Sign out" })).toBeEnabled();
    expect(await axe(tab, "axe-case-error")).toEqual([]);
    expect(await sidewaysScrollWhenNarrow(tab)).toBe(0);

    // The page is held back until the button has been seen while it waits.
    let letThrough: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      letThrough = resolve;
    });
    const theCase = (url: URL) => url.pathname === CASE;
    await tab.route(theCase, async (route) => {
      await held;
      await route.continue();
    });
    await alert.evaluate((element) => {
      element.dataset.said = "once";
    });
    await tab.keyboard.press("Tab");
    await expect(tryAgain).toBeFocused();
    expect(await focusIsShown(tab)).toBe(true);
    await tab.keyboard.press("Enter");

    const trying = tab.getByRole("button", { name: "Trying again..." });
    await expect(trying).toHaveAttribute("aria-disabled", "true");
    await expect(trying).toBeFocused();
    letThrough();

    // The failure came back: it is said again, by a new element.
    await expect(tryAgain).toHaveAttribute("aria-disabled", "false");
    await expect(failed).toBeFocused();
    await expect(alert).toBeVisible();
    await expect(alert).not.toHaveAttribute("data-said");
    await tab.unroute(theCase);

    await tab.evaluate(() => {
      window.name = "cards-can-be-drawn";
    });
    await tab.keyboard.press("Tab");
    await expect(tryAgain).toBeFocused();
    await tab.keyboard.press("Enter");

    await expect(caseHeading(tab)).toBeVisible();
    await expect(failed).toBeHidden();
    await expect(caseHeading(tab)).toBeFocused();
    await expect(
      tab
        .getByRole("region", { name: "Review points" })
        .getByRole("heading", { level: 3 }),
    ).toHaveCount(6);
    await tab.close();
  });

  // A browser context of its own, with the same session: its cookies are
  // removed, and the pages of the flows keep theirs.
  await test.step("'Try again' on an error page whose session has ended leads to the sign-in page", async () => {
    const other = await browser.newContext({
      baseURL,
      storageState: await context.storageState(),
    });
    const tab = await other.newPage();
    await failToDrawTheCards(tab);
    await tab.goto(CASE);
    await expect(
      tab.getByRole("heading", { level: 1, name: "Something went wrong" }),
    ).toBeVisible();

    await other.clearCookies();
    await tab.getByRole("button", { name: "Try again" }).focus();
    await tab.keyboard.press("Enter");

    await expect(tab).toHaveURL("/sign-in");
    await expect(
      tab.getByRole("button", { name: "Sign in with Microsoft" }),
    ).toBeEnabled();
    await other.close();
  });
}
