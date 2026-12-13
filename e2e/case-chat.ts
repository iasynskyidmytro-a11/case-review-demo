import { expect, type Locator, type Page, test } from "@playwright/test";
import { TWO_COLUMNS_FROM, WIDTHS } from "./case-layout";
import {
  type Axe,
  chatStored,
  focusIsShown,
  sidewaysScroll,
} from "./case-page";

const GREETING =
  "I'm running in demo mode, but we can still have some fun! Ask me for a joke, or let's get down to business and talk about motor vehicle expenses or the loan to a director.";
const PHRASES = ["joke", "motor vehicle expenses", "the loan to a director"];
const MOTOR =
  "Motor vehicle expenses are $18,450.00 this year against $12,470.00 last year, which is 48% more. No logbook is on file, so the share of business use cannot be shown yet.";
const SUPER =
  "The June quarter contribution of $3,120.00 left the bank account on 31 July 2025, after the due date. The suggestion is to leave it out of this year's deductions until the client shows when it was paid.";
const GST =
  "The activity statements report $41,860.00 of GST on sales and the ledger shows $43,115.00. The difference is $1,255.00, which points to invoices that are in the ledger but not in a statement.";
const ABOUT_MOTOR = "motor vehicle expenses - why are they flagged?";
const ABOUT_THE_LOAN = "And the loan to a director?";
const ABOUT_SUPER = "When was the super paid?";
const ABOUT_GST = "What about the GST?";
const LONG_QUESTION =
  "Is https://files.example/ledgers/2025/a-very-long-address-with-no-space-in-it-that-has-to-break-inside-the-message.pdf the right file?";
const END_OF_THE_JOKE = 'Butler: "Not at all, sir."';
const NOT_COMPLETED = "The answer was not completed.";
const NOT_COPIED = "Couldn't copy. Try again.";
const COPY = { name: "Copy response" };
const TRY_AGAIN = { name: "Try again" };
const SLOW = { timeout: 15_000 };
const FITS = {
  scrollsSideways: false,
  stickingOut: 0,
  copyOverText: 0,
  phrasesOutOfTheirText: 0,
  marksThatStartALine: 0,
};
// Somewhere in these two ranges a phrase of the first message fits at the
// end of its line and the comma after it does not. Where, depends on the
// browser and on the room it keeps for a scrollbar.
const WHERE_A_PHRASE_ENDS_A_LINE = [
  ...Array.from({ length: 13 }, (_, index) => 384 + index * 2),
  ...Array.from({ length: 17 }, (_, index) => 1164 + index * 4),
];
// The messages of the last steps: the first message, a joke and an answer
// with phrases, between them two questions.
const AT_THE_END = { ...FITS, copyButtons: 3, phrases: 6 };

function said(where: Locator) {
  return where.evaluate((element) => {
    const texts = (selector: string) =>
      Array.from(
        element.querySelectorAll(selector),
        (part) => part.textContent,
      ).filter((text) => text !== "");
    return {
      status: texts("[role=status]"),
      alerts: texts("[role=alert]"),
      otherLiveRegions: element.querySelectorAll("[aria-live]").length,
    };
  });
}

function fit(messages: Locator) {
  return messages.evaluate((list) => {
    const box = list.getBoundingClientRect();
    const rect = (element: Element) => element.getBoundingClientRect();
    const over = (one: DOMRect, other: DOMRect) =>
      one.left < other.right - 0.5 &&
      other.left < one.right - 0.5 &&
      one.top < other.bottom - 0.5 &&
      other.top < one.bottom - 0.5;
    const phrases = [...list.querySelectorAll("p button")];
    const copyButtons = list.querySelectorAll('button[aria-label^="Cop"]');
    return {
      copyButtons: copyButtons.length,
      phrases: phrases.length,
      scrollsSideways: list.scrollWidth > list.clientWidth,
      stickingOut: [...list.querySelectorAll("li, li *")].filter(
        (part) =>
          rect(part).left < box.left - 0.5 ||
          rect(part).right > box.right + 0.5,
      ).length,
      copyOverText: [...list.querySelectorAll("li")].filter((item) => {
        const copy = item.querySelector('button[aria-label^="Cop"]');
        return (
          copy !== null &&
          [...item.querySelectorAll(":scope > p")].some((text) =>
            over(rect(copy), rect(text)),
          )
        );
      }).length,
      phrasesOutOfTheirText: phrases.filter((phrase) => {
        const text = phrase.closest("p");
        return (
          text === null ||
          rect(phrase).left < rect(text).left - 0.5 ||
          rect(phrase).right > rect(text).right + 0.5
        );
      }).length,
      marksThatStartALine: phrases.filter((phrase) => {
        const after = phrase.nextSibling;
        if (after === null || !/^[,.;:!?)]/.test(after.textContent ?? "")) {
          return false;
        }
        const mark = document.createRange();
        mark.setStart(after, 0);
        mark.setEnd(after, 1);
        return mark.getBoundingClientRect().top >= rect(phrase).bottom - 3;
      }).length,
    };
  });
}

function toTheEnd(messages: Locator): Promise<number> {
  return messages.evaluate(
    (list) => list.scrollHeight - list.clientHeight - list.scrollTop,
  );
}

function refuseTheClipboard(page: Page): Promise<void> {
  return page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("Refused.")) },
    });
  });
}

// Leaves a history in the chat: the sign-out that follows has to remove it.
export async function checkCaseChat(page: Page, axe: Axe): Promise<void> {
  const chat = page.getByRole("region", { name: "Chat" });
  const openChat = page.getByRole("button", { name: "Open chat" });
  const panel = page.getByRole("dialog", { name: "Chat" });
  const messages = page.getByRole("list", { name: "Messages" });
  const items = messages.getByRole("listitem");
  const field = page.getByRole("textbox", { name: "Message" });
  const send = page.getByRole("button", { name: "Send" });
  const stop = page.getByRole("button", { name: "Stop" });
  const demoControls = page.getByRole("button", { name: "Demo controls" });
  const controls = page.getByRole("dialog", { name: "Demo controls" });
  const phrasesOf = (message: Locator) =>
    message.locator("p button").allTextContents();

  const ask = async (question: string) => {
    await field.focus();
    await page.keyboard.type(question);
    await page.keyboard.press("Enter");
  };

  // The keyboard and not a click: a browser such as Safari does not put the
  // focus on a button that is clicked, and the focus is what these steps
  // follow.
  const press = async (button: Locator) => {
    await button.focus();
    await page.keyboard.press("Enter");
  };

  const inTheDemoControls = async (act: () => Promise<void>) => {
    await press(demoControls);
    await expect(controls).toBeVisible();
    await act();
    await page.keyboard.press("Escape");
    await expect(controls).toBeHidden();
    await expect(demoControls).toBeFocused();
  };

  const flip = async (name: string, on: boolean) => {
    await inTheDemoControls(async () => {
      const control = controls.getByRole("checkbox", { name });
      await control.focus();
      await page.keyboard.press("Space");
      await expect(control).toBeChecked({ checked: on });
    });
  };

  const refuseACopyOfTheLastAnswer = async () => {
    await refuseTheClipboard(page);
    const copy = items.last().getByRole("button", COPY);
    await press(copy);
    await expect(items.last().getByRole("alert")).toHaveText(NOT_COPIED);
    await expect(copy).toBeFocused();
  };

  // The column is waited for: while the screen gets wide the panel is still
  // in the page for a moment, hidden, and its list would be measured.
  const showTheChat = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    if (width >= TWO_COLUMNS_FROM) {
      await expect(chat).toBeVisible();
    } else if (!(await panel.isVisible())) {
      await press(openChat);
      await expect(panel).toBeVisible();
    }
    await expect(messages).toBeVisible();
    await expect(items).toHaveCount(5);
    if ((await messages.getByRole("alert").count()) === 0) {
      await refuseACopyOfTheLastAnswer();
    }
  };

  await page.setViewportSize({ width: 1280, height: 720 });

  await test.step("the chat opens with its first message, and a phrase of it is put into the message field and not sent", async () => {
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText(GREETING);
    expect(await phrasesOf(items.first())).toEqual(PHRASES);
    await expect(field).toHaveValue("");
    expect(await said(chat)).toEqual({
      status: [],
      alerts: [],
      otherLiveRegions: 0,
    });
    expect(await axe(page, "axe-case-chat-first-message")).toEqual([]);

    await messages.focus();
    await page.keyboard.press("Tab");
    await expect(items.first().getByRole("button", COPY)).toBeFocused();
    const copyRing = await focusIsShown(page);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(
      items.first().getByRole("button", { name: PHRASES[1] }),
    ).toBeFocused();
    const phraseRing = await focusIsShown(page);
    await page.keyboard.press("Enter");

    expect({ copyRing, phraseRing }).toEqual({
      copyRing: true,
      phraseRing: true,
    });
    await expect(field).toHaveValue(PHRASES[1]);
    await expect(field).toBeFocused();
    expect(await focusIsShown(page)).toBe(true);
    await expect(items).toHaveCount(1);
    expect(await chatStored(page)).toEqual([]);
  });

  await test.step("a question sent with Enter is answered, and the whole answer is said once", async () => {
    await page.keyboard.type(" - why are they flagged?");
    await page.keyboard.press("Enter");

    await expect(items).toHaveCount(3);
    await expect(items.nth(1)).toContainText(`You${ABOUT_MOTOR}`);
    await expect(field).toHaveValue("");
    await expect(field).toBeFocused();
    await expect(items.nth(2)).toContainText(MOTOR);
    await expect(chat.getByText("Answering...")).toHaveCount(0);
    await expect(send).toBeVisible();
    await expect(items.nth(2).getByRole("button", COPY)).toBeVisible();
    expect(await said(chat)).toEqual({
      status: [`Assistant: ${MOTOR}`],
      alerts: [],
      otherLiveRegions: 0,
    });
    expect(await axe(page, "axe-case-chat-history")).toEqual([]);
  });

  await test.step("with slow requests the answer comes in parts, and Stop keeps the part that came", async () => {
    await flip("Slow requests", true);
    await ask(ABOUT_THE_LOAN);
    const answer = items.nth(4);

    await expect(answer.getByText("Answering...")).toBeVisible();
    await expect(stop).toBeVisible();
    await expect(answer.getByRole("button", COPY)).toHaveCount(0);
    await expect(answer).toContainText("The loan account", SLOW);
    await press(stop);

    await expect(answer.getByText("Stopped")).toBeVisible();
    await expect(answer.getByRole("button", TRY_AGAIN)).toBeVisible();
    await expect(answer.getByRole("button", COPY)).toBeVisible();
    await expect(answer).not.toContainText("will be signed");
    await expect(chat.getByText("Answering...")).toHaveCount(0);
    await expect(send).toBeFocused();
    expect(await said(chat)).toEqual({
      status: ["Answer stopped."],
      alerts: [],
      otherLiveRegions: 0,
    });
    expect(await axe(page, "axe-case-chat-stopped")).toEqual([]);

    await flip("Slow requests", false);
  });

  await test.step("a new question is answered after Stop, and only the last question can be asked again", async () => {
    await ask(ABOUT_SUPER);

    await expect(items).toHaveCount(7);
    await expect(items.nth(6)).toContainText(SUPER);
    await expect(items.nth(4).getByText("Stopped")).toBeVisible();
    await expect(chat.getByRole("button", TRY_AGAIN)).toHaveCount(0);
    expect((await said(chat)).status).toEqual([`Assistant: ${SUPER}`]);
  });

  await test.step("an answer that fails keeps its part, and Try again brings the whole answer to the same question", async () => {
    await flip("Fail next answer", true);
    await ask(ABOUT_GST);
    const answer = items.nth(8);

    await expect(answer.getByRole("alert")).toHaveText(NOT_COMPLETED);
    await expect(answer).toContainText("The activity statements");
    await expect(answer).not.toContainText("not in a statement");
    await expect(answer.getByRole("button", COPY)).toBeVisible();
    expect((await said(chat)).alerts).toEqual([NOT_COMPLETED]);
    expect(await axe(page, "axe-case-chat-failed")).toEqual([]);

    await press(answer.getByRole("button", TRY_AGAIN));

    await expect(answer).toContainText(GST);
    await expect(field).toBeFocused();
    await expect(chat.getByRole("alert")).toHaveCount(0);
    await expect(chat.getByRole("button", TRY_AGAIN)).toHaveCount(0);
    await expect(items).toHaveCount(9);
    await expect(messages.getByText(ABOUT_GST)).toHaveCount(1);
    expect(await said(chat)).toEqual({
      status: [`Assistant: ${GST}`],
      alerts: [],
      otherLiveRegions: 0,
    });
    expect(
      (await chatStored(page)).map(({ role, text }) => `${role}: ${text}`),
    ).toEqual([
      `user: ${ABOUT_MOTOR}`,
      `assistant: ${MOTOR}`,
      `user: ${ABOUT_THE_LOAN}`,
      `user: ${ABOUT_SUPER}`,
      `assistant: ${SUPER}`,
      `user: ${ABOUT_GST}`,
      `assistant: ${GST}`,
    ]);
  });

  await test.step("a copy that the browser refuses says so once, under the line of the button, and the focus stays", async () => {
    await refuseACopyOfTheLastAnswer();

    expect(await focusIsShown(page)).toBe(true);
    expect(await said(chat)).toEqual({
      status: [],
      alerts: [NOT_COPIED],
      otherLiveRegions: 0,
    });
    expect(await fit(messages)).toEqual({
      ...FITS,
      copyButtons: 5,
      phrases: 3,
    });
    expect(await axe(page, "axe-case-chat-copy-refused")).toEqual([]);
  });

  await test.step("a reload keeps the questions and the whole answers", async () => {
    await page.reload();

    await expect(items).toContainText([
      GREETING,
      ABOUT_MOTOR,
      MOTOR,
      ABOUT_THE_LOAN,
      ABOUT_SUPER,
      SUPER,
      ABOUT_GST,
      GST,
    ]);
    await expect(chat.getByText("Stopped")).toHaveCount(0);
    await expect(chat.getByRole("alert")).toHaveCount(0);
    await expect.poll(() => toTheEnd(messages)).toBeLessThanOrEqual(1);
    expect((await said(chat)).status).toEqual([]);
  });

  await test.step("Reset demo leaves only the first message and an empty message field", async () => {
    await field.fill("A text that is not sent");

    await inTheDemoControls(async () => {
      await expect(
        controls.getByRole("checkbox", { name: "Fail next answer" }),
      ).not.toBeChecked();
      await press(controls.getByRole("button", { name: "Reset demo" }));
      await expect(
        controls.getByRole("status").filter({ hasText: "reset" }),
      ).toHaveText("The demo was reset.");
    });

    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText(GREETING);
    expect(await phrasesOf(items.first())).toEqual(PHRASES);
    await expect(field).toHaveValue("");
    expect(await chatStored(page)).toEqual([]);
  });

  await test.step("on a narrow screen the chat panel is closed while an answer comes, and the answer is there when the panel is opened again", async () => {
    await page.setViewportSize({ width: 390, height: 720 });
    await press(openChat);
    await expect(panel).toBeVisible();
    await ask("Tell me a joke");
    await expect(panel.getByText("Answering...")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(openChat).toBeFocused();
    // The answer is stored when it has ended.
    await expect
      .poll(async () => (await chatStored(page)).at(-1)?.role, SLOW)
      .toBe("assistant");
    await page.keyboard.press("Enter");

    await expect(panel).toBeVisible();
    await expect(items).toHaveCount(3);
    await expect(items.nth(2)).toContainText(END_OF_THE_JOKE);
    await expect(items.nth(2).locator("b")).toHaveCount(8);
    await expect(panel.getByText("Answering...")).toHaveCount(0);
    await expect(panel.getByRole("button", TRY_AGAIN)).toHaveCount(0);
    expect((await said(panel)).status).toEqual([]);
  });

  await test.step("the chat with a joke, a long question, phrases and a refused copy fits at every width", async () => {
    await ask(LONG_QUESTION);
    await expect(items).toHaveCount(5);
    await expect(items.nth(4)).toContainText(GREETING);
    await expect(panel.getByText("Answering...")).toHaveCount(0);
    expect(await phrasesOf(items.nth(4))).toEqual(PHRASES);
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();

    for (const width of [...WHERE_A_PHRASE_ENDS_A_LINE, ...WIDTHS]) {
      await showTheChat(width, 768);

      expect(
        await sidewaysScroll(page),
        `sideways scroll at ${String(width)} px`,
      ).toBeLessThanOrEqual(0);
      expect(await fit(messages), `the chat at ${String(width)} px`).toEqual(
        AT_THE_END,
      );
      await expect(field).toBeInViewport();
      await expect(send).toBeInViewport();
    }

    expect(await axe(page, "axe-case-chat-panel-320")).toEqual([]);
  });

  await test.step("in a low window the messages scroll, and the message field and its button can be reached", async () => {
    for (const width of [320, 1280]) {
      await showTheChat(width, 400);

      expect(
        await messages.evaluate(
          (list) => list.scrollHeight > list.clientHeight,
        ),
        `messages that scroll at ${String(width)} px`,
      ).toBe(true);
      await field.scrollIntoViewIfNeeded();
      await expect(field).toBeInViewport();
      await send.scrollIntoViewIfNeeded();
      await expect(send).toBeInViewport();
      expect(
        await sidewaysScroll(page),
        `sideways scroll at ${String(width)} px`,
      ).toBeLessThanOrEqual(0);
    }
  });

  await test.step("the chat fits with the text at twice its size", async () => {
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });

    for (const width of [1280, 320]) {
      await showTheChat(width, 768);

      expect(
        await sidewaysScroll(page),
        `sideways scroll at ${String(width)} px`,
      ).toBeLessThanOrEqual(0);
      expect(await fit(messages), `the chat at ${String(width)} px`).toEqual(
        AT_THE_END,
      );
      await field.scrollIntoViewIfNeeded();
      await expect(field).toBeInViewport();
      await send.scrollIntoViewIfNeeded();
      await expect(send).toBeInViewport();
    }

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(chat).toBeVisible();
    await expect(items).toHaveCount(5);
  });
}
