// @vitest-environment jsdom
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { QueryProvider } from "@/app/cases/query-provider";

it("gives the pages one client in the browser and keeps it across renders", () => {
  const seen: QueryClient[] = [];
  function Probe() {
    seen.push(useQueryClient());
    return null;
  }
  // A new element every time, so that React renders it again.
  const page = () => (
    <QueryProvider>
      <Probe />
    </QueryProvider>
  );

  const first = render(page());
  first.rerender(page());
  first.unmount();
  render(page());

  expect(seen.length).toBeGreaterThanOrEqual(3);
  expect(new Set(seen).size).toBe(1);
});
