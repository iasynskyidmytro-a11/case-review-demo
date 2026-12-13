import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { failTheNextDrawing } from "./case-errors";
import { type Axe, decided, stored } from "./case-page";

const CASE = "/cases/demo";
const HOUR = 60 * 60 * 1000;

function heading(page: Page) {
  return page.getByRole("heading", { level: 1, name: "Demo Joinery Pty Ltd" });
}

async function openCase(context: BrowserContext): Promise<Page> {
  const tab = await context.newPage();
  await tab.goto(CASE);
  await expect(heading(tab)).toBeVisible();
  return tab;
}

async function decide(page: Page, pointId: string): Promise<void> {
  const index = Number(pointId.replace("rp-", "")) - 1;
  await page
    .getByRole("region", { name: "Review points" })
    .getByRole("listitem")
    .nth(index)
    .getByRole("button", { name: "Accept" })
    .click();
  await expect.poll(() => decided(page)).toContain(pointId);
}

// The browser refuses the storage until the test puts a word into the name
// of the window, which stays through a reload.
async function refuseTheSessionStorage(
  target: Page | BrowserContext,
): Promise<void> {
  await target.addInitScript(() => {
    const own = Object.getOwnPropertyDescriptor(window, "sessionStorage");
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      get() {
        if (window.name !== "storage-allowed") {
          throw new DOMException("The operation is insecure.", "SecurityError");
        }
        return own?.get?.call(window) as Storage;
      },
    });
  });
}

function allowTheSessionStorage(page: Page): Promise<void> {
  return page.evaluate(() => {
    window.name = "storage-allowed";
  });
}

function cannotStart(page: Page) {
  return page.getByRole("heading", { level: 1, name: "The demo cannot start" });
}

// A listener and not a promise that waits for the request: such a promise
// is refused when no request comes, and after a step has failed nothing
// would hear that.
function watchForSignIn(page: Page): () => boolean {
  let asked = false;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/sign-in") asked = true;
  });
  return () => asked;
}

const IN_TIME = { timeout: 15_000 };

// Only the clock of the page is moved in these steps. The server still
// knows the session, so it sends the page from the sign-in page back to the
// case: what is checked is that the page removed its data and left.
async function backOnTheCaseWithNothingStored(page: Page): Promise<void> {
  await expect(page).toHaveURL(CASE);
  await expect(heading(page)).toBeVisible();
  expect(await decided(page)).toEqual([]);
}

export async function checkCaseSession(
  page: Page,
  browser: Browser,
  baseURL: string | undefined,
  axe: Axe,
): Promise<void> {
  const context = page.context();
  // The clock of Playwright belongs to a whole browser context. A step that
  // moves it gets a context of its own, with the same session, so that the
  // other pages keep the real time.
  const withItsOwnClock = async (): Promise<BrowserContext> => {
    const timed = await browser.newContext({
      baseURL,
      storageState: await context.storageState(),
    });
    await timed.clock.install();
    return timed;
  };

  await test.step("a reload keeps the demo data", async () => {
    await decide(page, "rp-1");

    await page.reload();

    await expect(heading(page)).toBeVisible();
    expect(await decided(page)).toEqual(["rp-1"]);
  });

  await test.step("another tab and another browser have data of their own", async () => {
    const session = (await stored(page))?.session;
    const tab = await openCase(context);
    const other = await browser.newContext({
      baseURL,
      storageState: await context.storageState(),
    });
    const elsewhere = await openCase(other);

    expect((await stored(tab))?.session).toBe(session);
    expect(await decided(tab)).toEqual([]);
    expect((await stored(elsewhere))?.session).toBe(session);
    expect(await decided(elsewhere)).toEqual([]);
    await decide(tab, "rp-2");
    expect(await decided(page)).toEqual(["rp-1"]);
    expect(await decided(elsewhere)).toEqual([]);

    await other.close();
    await tab.close();
  });

  await test.step("a browser that refuses the session storage", async () => {
    const tab = await context.newPage();
    await refuseTheSessionStorage(tab);
    const tryAgain = tab.getByRole("button", { name: "Try again" });

    await tab.goto(CASE);

    await expect(cannotStart(tab)).toBeVisible();
    // Next.js keeps an alert of its own in every page, for its route changes.
    await expect(
      tab
        .getByRole("alert")
        .filter({ hasText: "the browser does not let this page use it" }),
    ).toBeVisible();
    await expect(tab.getByText("Signed in as Demo user")).toBeVisible();
    await expect(tab.getByRole("button", { name: "Sign out" })).toBeEnabled();
    await expect(heading(tab)).toBeHidden();
    expect(await axe(tab, "axe-case-no-storage")).toEqual([]);

    await tryAgain.click();
    await expect(cannotStart(tab)).toBeVisible();

    await allowTheSessionStorage(tab);
    await tryAgain.click();

    await expect(heading(tab)).toBeVisible();
    await expect(cannotStart(tab)).toBeHidden();
    await expect(heading(tab)).toBeFocused();
    await expect(
      tab.getByRole("status").filter({ hasText: "The demo has started." }),
    ).toHaveCount(1);
    expect(await stored(tab)).not.toBeNull();
    await tab.close();
  });

  await test.step("the time of the session runs out in an open page", async () => {
    const timed = await withItsOwnClock();
    const tab = await openCase(timed);
    await decide(tab, "rp-3");
    const askedForSignIn = watchForSignIn(tab);

    await timed.clock.runFor(24 * HOUR);

    await expect.poll(askedForSignIn, IN_TIME).toBe(true);
    await backOnTheCaseWithNothingStored(tab);
    await timed.close();
  });

  await test.step("the user comes back to a tab whose timers did not run", async () => {
    const timed = await withItsOwnClock();
    const tab = await openCase(timed);
    await decide(tab, "rp-4");
    const askedForSignIn = watchForSignIn(tab);

    // The time moves and no timer runs, as in a tab that was asleep.
    await timed.clock.setSystemTime(Date.now() + 25 * HOUR);
    await tab.waitForTimeout(300);
    const noticedByItself = askedForSignIn();
    const kept = await decided(tab);
    // Playwright cannot hide a tab, so the page is told that it is shown.
    await tab.evaluate(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await expect.poll(askedForSignIn, IN_TIME).toBe(true);
    expect(noticedByItself).toBe(false);
    expect(kept).toEqual(["rp-4"]);
    await backOnTheCaseWithNothingStored(tab);
    await timed.close();
  });

  await test.step("the time of the session runs out in a page that cannot start the demo", async () => {
    const timed = await withItsOwnClock();
    await refuseTheSessionStorage(timed);
    const tab = await timed.newPage();
    await tab.goto(CASE);
    await expect(cannotStart(tab)).toBeVisible();
    const askedForSignIn = watchForSignIn(tab);

    await timed.clock.runFor(24 * HOUR);

    await expect.poll(askedForSignIn, IN_TIME).toBe(true);
    await timed.close();
  });

  await test.step("the time of the session runs out while the error page is shown", async () => {
    const timed = await withItsOwnClock();
    const tab = await openCase(timed);
    await decide(tab, "rp-5");
    await failTheNextDrawing(tab);
    // A press draws its card again. An answer that was still on its way can
    // draw the cards first, and then the error page is there already: so the
    // press is made in the page, on a button only if one is left.
    await tab.evaluate(() => {
      [...document.querySelectorAll("button")]
        .find((button) => button.textContent === "Accept")
        ?.click();
    });
    await expect(
      tab.getByRole("heading", { level: 1, name: "Something went wrong" }),
    ).toBeVisible();
    const askedForSignIn = watchForSignIn(tab);

    await timed.clock.runFor(24 * HOUR);

    await expect.poll(askedForSignIn, IN_TIME).toBe(true);
    await backOnTheCaseWithNothingStored(tab);
    await timed.close();
  });

  await test.step("a demo that starts late gets no more time for its session", async () => {
    const timed = await withItsOwnClock();
    await refuseTheSessionStorage(timed);
    const tab = await timed.newPage();
    await tab.goto(CASE);
    await expect(cannotStart(tab)).toBeVisible();
    const askedForSignIn = watchForSignIn(tab);

    await timed.clock.runFor(23 * HOUR);
    await allowTheSessionStorage(tab);
    await tab.getByRole("button", { name: "Try again" }).click();
    await expect(heading(tab)).toBeVisible();
    const leftBeforeItsTime = askedForSignIn();
    await timed.clock.runFor(HOUR);

    await expect.poll(askedForSignIn, IN_TIME).toBe(true);
    expect(leftBeforeItsTime).toBe(false);
    await timed.close();
  });

  // The browsers of Playwright do not keep a page in the back-forward cache,
  // so the page is told that it came out of it.
  await test.step("a page that the browser says it took from its cache is loaded again", async () => {
    const tab = await openCase(context);
    await tab.evaluate(() => {
      window.name = "";
      document.documentElement.dataset.before = "the cache";
    });
    const loaded = tab.waitForEvent("load");

    await tab.evaluate(() => {
      window.dispatchEvent(
        new PageTransitionEvent("pageshow", { persisted: true }),
      );
    });

    await loaded;
    await expect(heading(tab)).toBeVisible();
    expect(
      await tab.evaluate(() => document.documentElement.dataset.before),
    ).toBeUndefined();
    await tab.close();
  });

  expect(await decided(page)).toEqual(["rp-1"]);
}
