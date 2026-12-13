import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  type Axe,
  type StoredMessage,
  sidewaysScroll,
  storeChat,
} from "./case-page";

export const WIDTHS = [1440, 1280, 1024, 960, 768, 390, 320];
export const TWO_COLUMNS_FROM = 1024;
const HEIGHT = 768;
const FIELD = { name: "Message" };
// The chat of the demo has a first message of its own above the history.
const HISTORY = 24;

function longHistory(): StoredMessage[] {
  const id = (index: number) =>
    `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
  return Array.from({ length: HISTORY }, (_, index): StoredMessage => {
    const createdAt = new Date(
      Date.UTC(2025, 7, 14, 3, 0, index),
    ).toISOString();
    return index % 2 === 0
      ? {
          id: id(index),
          role: "user",
          text: `Question ${String(index / 2 + 1)}\nin two lines`,
          createdAt,
        }
      : {
          id: id(index),
          role: "assistant",
          text: "Motor vehicle expenses are $18,450.00 this year against $12,470.00 last year, which is 48% more.",
          createdAt,
          inReplyTo: id(index - 1),
        };
  });
}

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

async function heightOf(part: Locator): Promise<number> {
  return (await part.boundingBox())?.height ?? 0;
}

function lines(count: number): string {
  return Array.from(
    { length: count },
    (_, index) => `Line ${String(index + 1)}`,
  ).join("\n");
}

// Leaves the field empty. Gives the height of one line of the field, and how
// much a further line adds.
async function growsWithItsText(
  page: Page,
  field: Locator,
  messages: Locator,
): Promise<{ oneLine: number; line: number }> {
  const line = await field.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).lineHeight),
  );
  const toTheEnd = () =>
    messages.evaluate(
      (list) => list.scrollHeight - list.clientHeight - list.scrollTop,
    );
  await messages.evaluate((list) => {
    list.scrollTop = list.scrollHeight;
  });
  await field.fill("");
  const oneLine = await heightOf(field);
  const listAtFirst = await heightOf(messages);

  await field.focus();
  await page.keyboard.type("One");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("Two");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("Three");
  expect(await heightOf(field)).toBeCloseTo(oneLine + 2 * line, 0);
  expect(await heightOf(messages)).toBeCloseTo(listAtFirst - 2 * line, 0);
  await expect.poll(toTheEnd).toBeLessThanOrEqual(1);

  await field.fill("A line that is too long for the field. ".repeat(4));
  expect(await heightOf(field)).toBeGreaterThanOrEqual(oneLine + line - 0.5);

  await field.fill(lines(10));
  expect(await heightOf(field)).toBeCloseTo(oneLine + 5 * line, 0);
  expect((await scrollOf(field)).canScroll).toBe(true);

  await field.fill(lines(2));
  expect(await heightOf(field)).toBeCloseTo(oneLine + line, 0);
  expect((await scrollOf(field)).canScroll).toBe(false);
  await field.fill("");
  expect(await heightOf(field)).toBeCloseTo(oneLine, 0);
  expect(await heightOf(messages)).toBeCloseTo(listAtFirst, 0);

  return { oneLine, line };
}

export async function checkCaseLayout(page: Page, axe: Axe): Promise<void> {
  const header = page.getByRole("banner");
  const reviewPoints = page.getByRole("region", { name: "Review points" });
  const chat = page.getByRole("region", { name: "Chat" });
  const openChat = page.getByRole("button", { name: "Open chat" });
  const panel = page.getByRole("dialog", { name: "Chat" });
  const close = panel.getByRole("button", { name: "Close" });
  const messages = page.getByRole("list", { name: "Messages" });
  const field = page.getByRole("textbox", FIELD);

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
    await storeChat(page, longHistory());
    await expect(messages.getByRole("listitem")).toHaveCount(HISTORY + 1);
    await fill(bodyOf(reviewPoints));
    const atFirst = await messages.evaluate((list) => ({
      top: list.scrollTop,
      end: list.scrollHeight - list.clientHeight,
    }));

    await bodyOf(reviewPoints).evaluate((element) => {
      element.scrollTop = 500;
    });
    expect(await scrollOf(bodyOf(reviewPoints))).toEqual({
      top: 500,
      canScroll: true,
    });
    expect(atFirst.end).toBeGreaterThan(0);
    expect(Math.abs(atFirst.top - atFirst.end)).toBeLessThanOrEqual(1);
    expect((await scrollOf(messages)).top).toBe(atFirst.top);

    await messages.evaluate((list) => {
      list.scrollTop = 200;
    });
    expect((await scrollOf(bodyOf(reviewPoints))).top).toBe(500);
    expect((await scrollOf(messages)).top).toBe(200);
    expect(await scrollOf(bodyOf(chat))).toEqual({ top: 0, canScroll: false });
    await expect(field).toBeInViewport();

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
    await expect(messages.getByRole("listitem")).toHaveCount(HISTORY + 1);
    await expect(close).toBeFocused();
    expect((await panel.boundingBox())?.width).toBe(320);
    expect(
      await panel.evaluate((sheet) => getComputedStyle(sheet).borderLeftWidth),
    ).toBe("0px");
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0);
    expect((await scrollOf(messages)).canScroll).toBe(true);
    await expect(field).toBeInViewport();
    expect(
      await messages
        .getByRole("listitem")
        .nth(1)
        .locator("p")
        .last()
        .evaluate((bubble) => (bubble as HTMLElement).innerText),
    ).toBe("Question 1\nin two lines");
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
    await expect(field).toHaveCount(1);
    const left = await page.evaluate(() => ({
      panels: document.querySelectorAll("[role=dialog]").length,
      // Not a picture: the one beside a text that says the same is hidden
      // from assistive technology on purpose.
      outOfReach: document.querySelectorAll(
        ":not(svg)[aria-hidden=true], [inert]",
      ).length,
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
    await expect(field).toHaveCount(0);
    expect(
      await page.evaluate(() =>
        document.body.hasAttribute("data-scroll-locked"),
      ),
    ).toBe(false);

    await page.setViewportSize({ width: 1280, height: HEIGHT });
    await expect(chat).toBeVisible();
  });

  await test.step("the message field grows with its text in the column", async () => {
    await growsWithItsText(page, field, messages);
  });

  await test.step("the message field grows with its text in the panel, keeps the height of a text that is put back, and is one line again after a message is sent", async () => {
    await page.setViewportSize({ width: 390, height: HEIGHT });
    await openChat.click();
    await expect(panel).toBeVisible();
    const { oneLine, line } = await growsWithItsText(page, field, messages);

    await field.fill("One\nTwo\nThree");
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await openChat.click();
    await expect(field).toHaveValue("One\nTwo\nThree");
    expect(await heightOf(field)).toBeCloseTo(oneLine + 2 * line, 0);

    await field.focus();
    await page.keyboard.press("Enter");
    await expect(field).toHaveValue("");
    expect(await heightOf(field)).toBeCloseTo(oneLine, 0);
    await expect(messages.getByRole("listitem")).toHaveCount(HISTORY + 3);
    await expect(panel.getByText("Answering...")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await page.setViewportSize({ width: 1280, height: HEIGHT });
  });

  await test.step("text at twice its size", async () => {
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });

    for (const width of [1280, 1024, 320]) {
      await page.setViewportSize({ width, height: HEIGHT });
      await expect(reviewPoints).toBeVisible();
      expect(
        (await header.locator("img").boundingBox())?.width,
        `the icon of the app at ${String(width)} px`,
      ).toBe(28);
      expect(
        await sidewaysScroll(page),
        `sideways scroll at ${String(width)} px`,
      ).toBeLessThanOrEqual(0);
      if (width >= TWO_COLUMNS_FROM) {
        expect((await reviewPoints.boundingBox())?.height).toBeGreaterThan(100);
        expect((await chat.boundingBox())?.height).toBeGreaterThan(100);
      } else {
        await openChat.click();
        await expect(panel).toBeVisible();
      }
      await messages.scrollIntoViewIfNeeded();
      await expect(messages).toBeInViewport();
      await field.scrollIntoViewIfNeeded();
      await expect(field).toBeInViewport();
      expect(
        await sidewaysScroll(page),
        `sideways scroll with the chat at ${String(width)} px`,
      ).toBeLessThanOrEqual(0);
    }

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
  });

  // The browsers of the tests draw no scrollbar, so a width that jumps
  // cannot be seen in them. What is checked is that the room is kept.
  await test.step("a list that scrolls keeps room for its scrollbar", async () => {
    await page.setViewportSize({ width: 1280, height: HEIGHT });
    const gutterOf = (list: Locator) =>
      list.evaluate((element) => getComputedStyle(element).scrollbarGutter);

    expect(await gutterOf(bodyOf(reviewPoints))).toBe("stable");
    expect(await gutterOf(messages)).toBe("stable");
  });

  // Chromium and Firefox take the colours of the page away, as a contrast
  // theme of Windows does. WebKit has no such mode: it only turns the styles
  // for it on.
  await test.step("with forced colours a main button, the chosen filter and a switch can still be told", async () => {
    const borderOf = (part: Locator) =>
      part.evaluate((element) => getComputedStyle(element).borderTopWidth);
    const accept = reviewPoints.getByRole("button", { name: "Accept" }).first();
    const choices = page
      .getByRole("group", { name: "Show the review points" })
      .locator("label");
    const controls = page.getByRole("dialog", { name: "Demo controls" });
    const slow = controls.getByRole("checkbox", { name: "Slow requests" });
    const track = slow.locator("+ span");
    const knobStandsOut = () =>
      track.evaluate(
        (element) =>
          getComputedStyle(element, "::after").backgroundColor !==
          getComputedStyle(element).backgroundColor,
      );
    const usual = await borderOf(accept);

    await page.emulateMedia({ forcedColors: "active" });

    expect(usual).toBe("0px");
    expect(await borderOf(accept)).toBe("1px");
    await expect(choices.nth(0).locator("svg")).toBeVisible();
    await expect(choices.nth(1).locator("svg")).toBeHidden();
    // Chromium draws a plate in the colour of the page behind a text whose
    // colour it forces, and the words of the chosen filter, in the colour of
    // a selection, would not be seen on it. So the chosen filter sets its
    // colours itself. WebKit does not know the property.
    expect(
      await choices
        .nth(0)
        .evaluate(
          (label) =>
            (getComputedStyle(label) as { forcedColorAdjust?: string })
              .forcedColorAdjust ?? "none",
        ),
    ).toBe("none");
    await page.getByRole("button", { name: "Demo controls" }).click();
    await expect(controls).toBeVisible();
    expect(await borderOf(track)).toBe("1px");
    expect(await knobStandsOut()).toBe(true);
    await slow.focus();
    await page.keyboard.press("Space");
    await expect(slow).toBeChecked();
    expect(await knobStandsOut()).toBe(true);
    await page.keyboard.press("Space");
    await expect(slow).not.toBeChecked();
    await page.keyboard.press("Escape");
    await expect(controls).toBeHidden();

    await page.emulateMedia({ forcedColors: null });
  });

  await storeChat(page, []);
  await page.setViewportSize({ width: 1280, height: 720 });
}
