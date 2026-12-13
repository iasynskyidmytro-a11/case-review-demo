// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import NotFound from "@/app/not-found";

it("says that there is no such page and leads to the demo case", () => {
  render(<NotFound />);

  expect(
    screen.getByRole("heading", { level: 1, name: "Page not found" }),
  ).toBeVisible();
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(screen.getByText("There is no page at this address.")).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Go to the demo case" }),
  ).toHaveAttribute("href", "/cases/demo");
});
