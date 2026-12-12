import type { Page } from "@playwright/test";

export type Axe = (page: Page, name: string) => Promise<unknown[]>;

const KEY = "case-review-demo";

type Stored = { session: string; decisions: Record<string, unknown> };

export function stored(page: Page): Promise<Stored | null> {
  return page.evaluate((key) => {
    const value = sessionStorage.getItem(key);
    return value === null ? null : (JSON.parse(value) as Stored);
  }, KEY);
}

export async function decided(page: Page): Promise<string[]> {
  return Object.keys((await stored(page))?.decisions ?? {});
}

export function sidewaysScroll(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
}
