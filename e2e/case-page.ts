import type { Page } from "@playwright/test";

export type Axe = (page: Page, name: string) => Promise<unknown[]>;

const KEY = "case-review-demo";

type Stored = {
  session: string;
  decisions: Record<string, unknown>;
  messages?: StoredMessage[];
};

export function stored(page: Page): Promise<Stored | null> {
  return page.evaluate((key) => {
    const value = sessionStorage.getItem(key);
    return value === null ? null : (JSON.parse(value) as Stored);
  }, KEY);
}

export async function decided(page: Page): Promise<string[]> {
  return Object.keys((await stored(page))?.decisions ?? {});
}

export type StoredMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
  inReplyTo?: string;
};

export async function chatStored(page: Page): Promise<StoredMessage[]> {
  return (await stored(page))?.messages ?? [];
}

// A history that is long enough to scroll is written into the session
// storage: sent one by one, its questions would take a minute in every
// browser.
export async function storeChat(
  page: Page,
  messages: StoredMessage[],
): Promise<void> {
  await page.evaluate(
    ({ key, history }) => {
      const value = JSON.parse(sessionStorage.getItem(key) ?? "{}") as Record<
        string,
        unknown
      >;
      sessionStorage.setItem(
        key,
        JSON.stringify({ ...value, messages: history }),
      );
    },
    { key: KEY, history: messages },
  );
  await page.reload();
}

export function sidewaysScroll(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
}

export function focusIsShown(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const focused = document.activeElement;
    if (focused === null || focused === document.body) return false;
    const { outlineStyle, outlineWidth } = getComputedStyle(focused);
    return outlineStyle !== "none" && Number.parseFloat(outlineWidth) > 0;
  });
}

const NARROW = { width: 320, height: 768 };

// At the smallest width and with the text at twice its size, then back as
// the page was.
export async function sidewaysScrollWhenNarrow(page: Page): Promise<number> {
  const size = page.viewportSize();
  await page.setViewportSize(NARROW);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const scroll = await sidewaysScroll(page);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
  });
  if (size !== null) await page.setViewportSize(size);
  return scroll;
}
