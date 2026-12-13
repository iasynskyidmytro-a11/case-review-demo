// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import CaseError from "@/app/cases/error";

function show() {
  const retry = vi.fn<() => void>();
  render(
    <CaseError
      error={new Error("A failure.")}
      reset={vi.fn<() => void>()}
      retry={retry}
    />,
  );
  return retry;
}

it("keeps 'Try again' and says how to get out of a failure that stays", async () => {
  const user = userEvent.setup();
  const retry = show();

  await user.click(screen.getByRole("button", { name: "Try again" }));

  expect(retry).toHaveBeenCalledTimes(1);
  expect(
    screen.getByRole("heading", { level: 1, name: "Something went wrong" }),
  ).toBeVisible();
  expect(
    screen.getByText("If this message stays, sign out and sign in again."),
  ).toBeVisible();
});

it("signs the user out and leaves for the sign-in page", async () => {
  const assign = vi.fn<(url: string) => void>();
  // The client of the sign-in library reads the address of the page, and so
  // does the picture of the brand.
  const { origin, href } = window.location;
  vi.stubGlobal("location", { origin, href, assign });
  const requests: string[] = [];
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : input.toString();
    requests.push(new URL(url, origin).pathname);
    return Promise.resolve(Response.json({ success: true }));
  });
  const user = userEvent.setup();
  show();

  await user.click(screen.getByRole("button", { name: "Sign out" }));

  await waitFor(() => {
    expect(assign).toHaveBeenCalledWith("/sign-in");
  });
  expect(requests).toEqual(["/api/auth/sign-out"]);
});
