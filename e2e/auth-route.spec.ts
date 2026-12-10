import { expect, test } from "@playwright/test";

test("the sign-in route answers a GET request", async ({ request }) => {
  const response = await request.get("/api/auth/ok");
  const body: unknown = await response.json();

  expect(response.status()).toBe(200);
  expect(body).toEqual({ ok: true });
});

test("the sign-in route answers a POST request, also with no session", async ({
  request,
}) => {
  const response = await request.post("/api/auth/sign-out", { data: {} });
  const body: unknown = await response.json();

  expect(response.status()).toBe(200);
  expect(body).toEqual({ success: true });
});
