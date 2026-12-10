import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// There is no "wcag22a": axe has no level A rule that is new in WCAG 2.2.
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
