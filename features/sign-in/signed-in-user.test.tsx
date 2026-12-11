// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SignedInUser } from "@/features/sign-in/signed-in-user";

describe("the signed-in user", () => {
  it("is shown by name", () => {
    render(<SignedInUser name="Alex Example" />);

    expect(screen.getByText("Alex Example")).toBeVisible();
  });

  it("gets a neutral label when the account has no name", () => {
    render(<SignedInUser name="" />);

    expect(screen.getByText("Signed-in user")).toBeVisible();
  });

  it("is told when the sign-out did not work, and can try again", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.reject(new TypeError("Failed to fetch")),
    );
    const user = userEvent.setup();
    render(<SignedInUser name="Alex Example" />);

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Sign-out did not work. Try again.",
    );
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveAttribute(
      "aria-disabled",
      "false",
    );
  });
});
