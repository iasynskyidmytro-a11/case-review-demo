import { expect, type Locator, type Page, test } from "@playwright/test";

const WIDTHS = [1440, 1280, 1024, 960, 768, 390, 320];
const TWO_COLUMNS_FROM = 1024;
const HEIGHT = 768;

function sidewaysScroll(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
}

// The part of a column under its heading: the one that scrolls.
function bodyOf(region: Locator): Locator {
  return region.locator("> div").nth(1);
}

async function fill(body: Locator): Promise<void> {
  await body.evaluate((element) => {
    const filler = document.createElement("div");
    filler.style.height = "3000px";
    // An empty box would give way in a column that has no room for it.
    filler.style.flexShrink = "0";
    filler.dataset.filler = "";
    element.append(filler);
  });
}

async function scrollOf(body: Locator) {
  return body.evaluate((element) => ({
    top: element.scrollTop,
    canScroll: element.scrollHeight > element.clientHeight,
  }));
}

type Axe = (page: Page, name: string) => Promise<unknown[]>;

// Runs inside the one test that is signed in: a second sign-in would go over
// the limit of the server.
export async function checkCaseLayout(page: Page, axe: Axe): Promise<void> {
  const header = page.getByRole("banner");
  const reviewPoints = page.getByRole("region", { name: "Review points" });
  const chat = page.getByRole("region", { name: "Chat" });
  const openChat = page.getByRole("button", { name: "Open chat" });
  const panel = page.getByRole("dialog", { name: "Chat" });
  const close = panel.getByRole("button", { name: "Close" });

  for (const width of WIDTHS) {
    await test.step(`the layout at ${String(width)} px`, async () => {
      await page.setViewportSize({ width, height: HEIGHT });

      await expect(reviewPoints).toBeVisible();
      if (width >= TWO_COLUMNS_FROM) {
        await expect(chat).toBeVisible();
        await expect(openChat).toBeHidden();
        const left = await reviewPoints.boundingBox();
        const right = await chat.boundingBox();
        expect(left?.x).toBeGreaterThanOrEqual(0);
        expect((left?.x ?? 0) + (left?.width ?? 0)).toBeLessThanOrEqual(
          right?.x ?? 0,
        );
        expect(left?.y).toBe(right?.y);
        expect((right?.x ?? 0) + (right?.width ?? 0)).toBeLessThanOrEqual(
          width,
        );
        expect(left?.width).toBeGreaterThan(right?.width ?? 0);
      } else {
        await expect(chat).toBeHidden();
        await expect(openChat).toBeVisible();
        // The one column takes all the width that the padding of the working
        // area leaves, and the working area takes the page.
        const room = await page.getByRole("main").evaluate((main) => {
          const style = getComputedStyle(main);
          const left = Number.parseFloat(style.paddingLeft);
          const right = Number.parseFloat(style.paddingRight);
          return {
            left: main.getBoundingClientRect().left + left,
            width: main.clientWidth - left - right,
            ofThePage:
              main.getBoundingClientRect().width -
              document.documentElement.clientWidth,
          };
        });
        const only = await reviewPoints.boundingBox();
        expect(room.ofThePage).toBe(0);
        expect(only?.x).toBeCloseTo(room.left, 0);
        expect(only?.width).toBeCloseTo(room.width, 0);
      }
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0);
    });
  }

  await test.step("two columns that scroll each by itself, under a header that stays", async () => {
    await page.setViewportSize({ width: 1366, height: HEIGHT });
    await fill(bodyOf(reviewPoints));
    await fill(bodyOf(chat));

    await bodyOf(reviewPoints).evaluate((element) => {
      element.scrollTop = 500;
    });
    expect(await scrollOf(bodyOf(reviewPoints))).toEqual({
      top: 500,
      canScroll: true,
    });
    expect(await scrollOf(bodyOf(chat))).toEqual({ top: 0, canScroll: true });

    await bodyOf(chat).evaluate((element) => {
      element.scrollTop = 200;
    });
    expect((await scrollOf(bodyOf(reviewPoints))).top).toBe(500);
    expect((await scrollOf(bodyOf(chat))).top).toBe(200);

    const pageScroll = await page.evaluate(() => ({
      top: window.scrollY,
      canScroll: document.documentElement.scrollHeight > window.innerHeight,
    }));
    expect(pageScroll).toEqual({ top: 0, canScroll: false });
    expect((await header.boundingBox())?.y).toBe(0);
    await expect(
      reviewPoints.getByRole("heading", { name: "Review points" }),
    ).toBeInViewport();
    await expect(chat.getByRole("heading", { name: "Chat" })).toBeInViewport();
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0);
  });

  await test.step("one column that scrolls with the page", async () => {
    await page.setViewportSize({ width: 768, height: HEIGHT });

    expect((await scrollOf(bodyOf(reviewPoints))).canScroll).toBe(false);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight > window.innerHeight,
      ),
    ).toBe(true);
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0);

    await page.evaluate(() => {
      for (const filler of document.querySelectorAll("[data-filler]")) {
        filler.remove();
      }
    });
  });

  await test.step("the chat panel with the keyboard", async () => {
    await page.setViewportSize({ width: 320, height: HEIGHT });
    await openChat.focus();
    await page.keyboard.press("Enter");

    await expect(panel).toBeVisible();
    await expect(panel.getByText("The chat is not built yet.")).toBeVisible();
    await expect(close).toBeFocused();
    expect((await panel.boundingBox())?.width).toBe(320);
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0);
    expect(await axe(page, "axe-case-chat-panel")).toEqual([]);

    await page.keyboard.press("Tab");
    await expect(panel.locator(":focus")).toHaveCount(1);
    await page.keyboard.press("Escape");

    await expect(panel).toBeHidden();
    await expect(openChat).toBeFocused();
  });

  await test.step("the chat panel beside the review points, closed by its button and by a press beside it", async () => {
    await page.setViewportSize({ width: 960, height: HEIGHT });
    await openChat.click();

    await expect(panel).toBeVisible();
    const box = await panel.boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBe(960);
    expect(box?.width).toBeLessThan(960);
    expect(box?.height).toBe(HEIGHT);
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0);

    await close.click();
    await expect(panel).toBeHidden();
    await expect(openChat).toBeFocused();

    await openChat.click();
    await expect(panel).toBeVisible();
    // The library starts to listen for a press beside the panel one timer
    // after the panel opens. This timer is set later, so it ends later.
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
    await page.mouse.click(40, 400);
    await expect(panel).toBeHidden();
  });

  await test.step("a panel left open when the screen gets wide leaves nothing behind", async () => {
    await openChat.click();
    await expect(panel).toBeVisible();
    await expect(close).toBeFocused();

    await page.setViewportSize({ width: 1280, height: HEIGHT });

    await expect(panel).toBeHidden();
    await expect(chat).toBeVisible();
    await expect(page.getByText("The chat is not built yet.")).toHaveCount(1);
    const left = await page.evaluate(() => ({
      panels: document.querySelectorAll("[role=dialog]").length,
      outOfReach: document.querySelectorAll("[aria-hidden=true], [inert]")
        .length,
      scrollLocked: document.body.hasAttribute("data-scroll-locked"),
      pointerEvents: getComputedStyle(document.body).pointerEvents,
      // The button that opened the panel is not shown on a wide screen, so
      // the focus cannot go back to it.
      focus: document.activeElement?.tagName,
      atTheLeft: document
        .elementFromPoint(300, 400)
        ?.closest("section")
        ?.getAttribute("aria-label"),
      atTheRight: document
        .elementFromPoint(1200, 400)
        ?.closest("section")
        ?.getAttribute("aria-label"),
    }));
    expect(left).toEqual({
      panels: 0,
      outOfReach: 0,
      scrollLocked: false,
      pointerEvents: "auto",
      focus: "BODY",
      atTheLeft: "Review points",
      atTheRight: "Chat",
    });

    // A panel that still held the focus would take it back from here.
    await page.getByRole("button", { name: "Sign out" }).focus();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeFocused();
    await fill(bodyOf(reviewPoints));
    await bodyOf(reviewPoints).hover();
    await page.mouse.wheel(0, 300);
    await expect
      .poll(async () => (await scrollOf(bodyOf(reviewPoints))).top)
      .toBeGreaterThan(0);
    await page.evaluate(() => {
      for (const filler of document.querySelectorAll("[data-filler]")) {
        filler.remove();
      }
    });
  });

  await test.step("the panel stays closed when the screen is narrow again", async () => {
    await page.setViewportSize({ width: 960, height: HEIGHT });

    await expect(openChat).toBeVisible();
    await expect(panel).toBeHidden();
    await expect(chat).toBeHidden();
    await expect(page.getByText("The chat is not built yet.")).toHaveCount(0);
    expect(
      await page.evaluate(() =>
        document.body.hasAttribute("data-scroll-locked"),
      ),
    ).toBe(false);

    await page.setViewportSize({ width: 1280, height: HEIGHT });
    await expect(chat).toBeVisible();
  });

  await test.step("text at twice its size", async () => {
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });

    for (const width of [1280, 1024, 320]) {
      await page.setViewportSize({ width, height: HEIGHT });
      await expect(reviewPoints).toBeVisible();
      expect(
        await sidewaysScroll(page),
        `sideways scroll at ${String(width)} px`,
      ).toBeLessThanOrEqual(0);
      if (width >= TWO_COLUMNS_FROM) {
        expect((await reviewPoints.boundingBox())?.height).toBeGreaterThan(100);
        expect((await chat.boundingBox())?.height).toBeGreaterThan(100);
      }
    }

    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
  });

  await page.setViewportSize({ width: 1280, height: 720 });
}
