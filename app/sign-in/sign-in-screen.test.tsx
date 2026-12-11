// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignInScreen } from "@/app/sign-in/sign-in-screen";

const MICROSOFT = { name: "Sign in with Microsoft" };
const DEMO_USER = { name: "Continue as demo user" };

// The answer of the server to the sign-in requests of the library's client.
let answer: () => Promise<Response> = () => new Promise(() => undefined);
let requests: string[] = [];

function tooManyRequests(): Promise<Response> {
  return Promise.resolve(
    Response.json({ message: "Too many requests." }, { status: 429 }),
  );
}

// One function for the whole file: the library's client keeps the `fetch`
// it finds on its first request.
function server(input: RequestInfo | URL): Promise<Response> {
  const url = input instanceof Request ? input.url : input.toString();
  requests.push(new URL(url, window.location.origin).pathname);
  return answer();
}

beforeEach(() => {
  answer = () => new Promise(() => undefined);
  requests = [];
  vi.stubGlobal("fetch", server);
});

function entry(name: { name: string }): HTMLElement {
  return screen.getByRole("button", name);
}

describe("the sign-in page", () => {
  it("has one main heading, one main landmark and both entries", () => {
    render(<SignInScreen demoUserEnabled failure={null} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Case Review Demo" }),
    ).toBeVisible();
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(entry(MICROSOFT)).toHaveAttribute("aria-disabled", "false");
    expect(entry(DEMO_USER)).toHaveAttribute("aria-disabled", "false");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("has no demo entry when the demo user is switched off", () => {
    render(<SignInScreen demoUserEnabled={false} failure={null} />);

    expect(entry(MICROSOFT)).toBeVisible();
    expect(screen.queryByRole("button", DEMO_USER)).toBeNull();
    expect(screen.queryByText(/demo user/i)).toBeNull();
  });

  it("shows a sign-in that is running and takes no second press", async () => {
    const user = userEvent.setup();
    render(<SignInScreen demoUserEnabled failure={null} />);

    await user.click(entry(DEMO_USER));

    const running = screen.getByRole("button", { name: "Signing in..." });
    expect(running).toHaveAttribute("aria-disabled", "true");
    expect(entry(MICROSOFT)).toHaveAttribute("aria-disabled", "true");
    await user.click(running);
    await user.click(entry(MICROSOFT));
    expect(requests).toEqual(["/api/auth/sign-in/anonymous"]);
  });

  it("says when there were too many attempts, and takes another one", async () => {
    answer = tooManyRequests;
    const user = userEvent.setup();
    render(<SignInScreen demoUserEnabled failure={null} />);

    await user.click(entry(DEMO_USER));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts. Wait a few seconds and try again.",
    );
    expect(entry(DEMO_USER)).toHaveAttribute("aria-disabled", "false");
    await user.click(entry(MICROSOFT));
    expect(requests).toEqual([
      "/api/auth/sign-in/anonymous",
      "/api/auth/sign-in/social",
    ]);
  });

  it("says when the sign-in did not work", async () => {
    answer = () => Promise.reject(new TypeError("Failed to fetch"));
    const user = userEvent.setup();
    render(<SignInScreen demoUserEnabled failure={null} />);

    await user.click(entry(MICROSOFT));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Sign-in did not work. Try again.",
    );
    expect(entry(MICROSOFT)).toHaveAttribute("aria-disabled", "false");
  });

  it("says when the sign-in was cancelled at Microsoft", () => {
    render(<SignInScreen demoUserEnabled failure="cancelled" />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Sign-in was cancelled. You can try again.",
    );
    expect(entry(MICROSOFT)).toHaveAttribute("aria-disabled", "false");
  });

  it("can be used again when the browser brings it back from its cache", async () => {
    const user = userEvent.setup();
    render(<SignInScreen demoUserEnabled failure={null} />);
    await user.click(entry(MICROSOFT));
    expect(entry(DEMO_USER)).toHaveAttribute("aria-disabled", "true");

    fireEvent(window, new PageTransitionEvent("pageshow", { persisted: true }));

    expect(entry(MICROSOFT)).toHaveAttribute("aria-disabled", "false");
    expect(entry(DEMO_USER)).toHaveAttribute("aria-disabled", "false");
  });
});
