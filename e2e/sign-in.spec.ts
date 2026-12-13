import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type TestInfo, test } from "@playwright/test";
import { checkCaseChat } from "./case-chat";
import { checkCaseErrors } from "./case-errors";
import { checkCaseLayout } from "./case-layout";
import {
  chatStored,
  focusIsShown,
  sidewaysScrollWhenNarrow,
} from "./case-page";
import { checkCaseReview } from "./case-review";
import { checkCaseSession } from "./case-session";

// There is no "wcag22a": axe has no level A rule that is new in WCAG 2.2.
const wcag22aa = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

function demoData(page: Page): Promise<string | null> {
  return page.evaluate(() => sessionStorage.getItem("case-review-demo"));
}

async function axeViolations(page: Page, testInfo: TestInfo, name: string) {
  const results = await new AxeBuilder({ page }).withTags(wcag22aa).analyze();
  await testInfo.attach(name, {
    body: JSON.stringify(results.violations, null, 2),
    contentType: "application/json",
  });
  return results.violations;
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

test("the start page leads a visitor with no session to the sign-in page", async ({
  page,
}) => {
  const errors = collectErrors(page);

  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL("/sign-in");
  await expect(page).toHaveTitle("Sign in - Case Review Demo");
  await expect(
    page.getByRole("heading", { level: 1, name: "Case Review Demo" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in with Microsoft" }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Continue as demo user" }),
  ).toBeEnabled();
  expect(errors).toEqual([]);
});

test("the sign-in page has no accessibility problem that axe can find", async ({
  page,
}, testInfo) => {
  await page.goto("/sign-in");
  await expect(
    page.getByRole("button", { name: "Sign in with Microsoft" }),
  ).toBeEnabled();

  expect(await axeViolations(page, testInfo, "axe-sign-in")).toEqual([]);
});

test("an address with no page shows the not-found page, which leads a visitor with no session to the sign-in page", async ({
  page,
  browserName,
}, testInfo) => {
  const response = await page.goto("/no-such-page");

  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle("Page not found - Case Review Demo");
  await expect(
    page.getByRole("heading", { level: 1, name: "Page not found" }),
  ).toBeVisible();
  await expect(
    page.getByText("There is no page at this address."),
  ).toBeVisible();
  expect(await axeViolations(page, testInfo, "axe-not-found")).toEqual([]);
  expect(await sidewaysScrollWhenNarrow(page)).toBe(0);

  const link = page.getByRole("link", { name: "Go to the demo case" });
  if (browserName === "webkit") {
    // Playwright WebKit on Windows skips links during Tab navigation.
    // Focus is set explicitly to test activation with Enter.
    await link.focus();
  } else {
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    expect(await focusIsShown(page)).toBe(true);
  }
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL("/sign-in");
  await expect(
    page.getByRole("button", { name: "Sign in with Microsoft" }),
  ).toBeEnabled();
});

test("a visitor with no session cannot learn which case ids exist", async ({
  page,
  request,
}) => {
  const answerTo = async (caseId: string) => {
    const answer = await request.get(`/cases/${caseId}`, { maxRedirects: 0 });
    return {
      status: answer.status(),
      leadsTo: answer.headers().location,
      body: await answer.text(),
    };
  };

  const unknown = await answerTo("no-such-case");
  const demo = await answerTo("demo");

  expect(unknown).toMatchObject({ status: 307, leadsTo: "/sign-in" });
  // The answer repeats the id it was asked for, and nothing else of the two
  // answers may differ.
  expect({
    ...unknown,
    body: unknown.body.replaceAll("no-such-case", "demo"),
  }).toEqual(demo);
  await page.goto("/cases/no-such-case");
  await expect(page).toHaveURL("/sign-in");
});

// The only test that signs in. The server lets three sign-ins through from
// one address in ten seconds, and there are three browsers: a second test
// that signs in would be refused.
test("the demo user signs in, sees the case page, signs out and is refused again", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  // One sign-in has to serve every check of the case page.
  test.setTimeout(180_000);
  const errors = collectErrors(page);
  const axe = (shown: Page, name: string) =>
    axeViolations(shown, testInfo, name);

  await page.goto("/cases/demo");
  await expect(page).toHaveURL("/sign-in");

  await page.getByRole("button", { name: "Continue as demo user" }).click();
  await expect(page).toHaveURL("/cases/demo");
  await expect(
    page.getByRole("heading", { level: 1, name: "Demo Joinery Pty Ltd" }),
  ).toBeVisible();
  await expect(
    page.getByText("Financial year 2025: 1 July 2024 to 30 June 2025"),
  ).toBeVisible();
  await expect(page.getByText("Signed in as Demo user")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeEnabled();
  // The checks below look at the page with its real cards.
  await expect(
    page
      .getByRole("region", { name: "Review points" })
      .getByRole("heading", { level: 3 }),
  ).toHaveCount(6);
  expect(await demoData(page)).not.toBeNull();
  expect(await axe(page, "axe-case")).toEqual([]);
  await checkCaseReview(page, axe);
  await checkCaseLayout(page, axe);
  await checkCaseSession(page, browser, baseURL, axe);
  await checkCaseChat(page, axe);

  await checkCaseErrors(page, browser, baseURL, axe);

  await page.goto("/sign-in");
  await expect(page).toHaveURL("/cases/demo");
  expect(await chatStored(page)).toHaveLength(4);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");
  expect(await demoData(page)).toBeNull();

  await page.goto("/cases/demo");
  await expect(page).toHaveURL("/sign-in");
  expect(errors).toEqual([]);
});
