// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage from "@/app/page";

describe("the start page", () => {
  it("shows the name of the project as the main heading", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Case Review Demo" }),
    ).toBeVisible();
  });

  it("has one main landmark", () => {
    render(<HomePage />);

    expect(screen.getAllByRole("main")).toHaveLength(1);
  });
});
