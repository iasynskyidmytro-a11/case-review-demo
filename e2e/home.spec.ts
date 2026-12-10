import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// The axe rules for WCAG 2.2 level AA: the A and AA rules of versions 2.0,
// 2.1 and 2.2. axe has no A rule that is new in 2.2, so there is no such tag.
const wcag22aa = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test("the start page opens without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Case Review Demo");
  await expect(
    page.getByRole("heading", { level: 1, name: "Case Review Demo" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

// An automated check finds only a part of the accessibility problems. It
// does not replace the checks by hand.
test("the start page has no accessibility problem that axe can find", async ({
  page,
}, testInfo) => {
  await page.goto("/");

  const results = await new AxeBuilder({ page }).withTags(wcag22aa).analyze();

  await testInfo.attach("axe-results", {
    body: JSON.stringify(results.violations, null, 2),
    contentType: "application/json",
  });
  expect(results.violations).toEqual([]);
});
