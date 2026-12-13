// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import AppError from "@/app/error";
import { SignInScreen } from "@/app/sign-in/sign-in-screen";

function show(error: unknown = new Error("A failure.")) {
  const retry = vi.fn<() => void>();
  render(<AppError error={error} reset={vi.fn<() => void>()} retry={retry} />);
  return retry;
}

it("says in plain words that the page failed, as an alert", () => {
  show();

  expect(
    screen.getByRole("heading", { level: 1, name: "Something went wrong" }),
  ).toBeVisible();
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "This page could not be shown. Try again.",
  );
});

it("takes the focus to its heading: the page it stands for is gone", () => {
  show();

  expect(
    screen.getByRole("heading", { level: 1, name: "Something went wrong" }),
  ).toHaveFocus();
});

it("shows nothing of the error itself", () => {
  show(
    Object.assign(new Error("connect ECONNREFUSED 10.0.0.5:5432"), {
      digest: "2914053817",
    }),
  );

  expect(document.body).not.toHaveTextContent("ECONNREFUSED");
  expect(document.body).not.toHaveTextContent("2914053817");
});

it("asks for the page again when 'Try again' is pressed", async () => {
  const user = userEvent.setup();
  const retry = show();

  await user.click(screen.getByRole("button", { name: "Try again" }));

  expect(retry).toHaveBeenCalledTimes(1);
});

// Next.js puts a page that works again in the place of its error page. Here
// a component of the test does that.
it("gives the focus to the heading of the sign-in page that 'Try again' brings back", async () => {
  function PageThatFailedOnce() {
    const [failed, setFailed] = useState(true);
    return failed ? (
      <AppError
        error={new Error("A failure.")}
        reset={vi.fn<() => void>()}
        retry={() => {
          setFailed(false);
        }}
      />
    ) : (
      <SignInScreen demoUserEnabled failure={null} />
    );
  }
  const user = userEvent.setup();
  render(<PageThatFailedOnce />);

  await user.click(screen.getByRole("button", { name: "Try again" }));

  expect(
    screen.getByRole("heading", { level: 1, name: "Case Review Demo" }),
  ).toHaveFocus();
});

it("offers no sign-out: its visitor may have no session", () => {
  show();

  expect(screen.getAllByRole("button")).toHaveLength(1);
});
