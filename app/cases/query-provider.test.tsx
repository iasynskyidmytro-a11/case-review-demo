// @vitest-environment jsdom
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import { QueryProvider } from "@/app/cases/query-provider";
import { endSession } from "@/lib/auth/session-end";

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

// Last in the file: the session stays ended for the page.
it("forgets every answer and cancels what is being fetched when the session ends", async () => {
  vi.stubGlobal("location", { assign: vi.fn() });
  const client = getQueryClient();
  const page = render(
    <QueryProvider>
      <p>The case</p>
    </QueryProvider>,
  );
  client.setQueryData(["case"], { clientName: "Demo Joinery Pty Ltd" });
  let cancelled = false;
  const fetching = client
    .query({
      queryKey: ["review-points"],
      queryFn: ({ signal }) =>
        new Promise<never>((_resolve, reject) => {
          signal.addEventListener("abort", () => {
            cancelled = true;
            reject(signal.reason as Error);
          });
        }),
    })
    .catch(() => "cancelled");
  await vi.waitFor(() => {
    expect(client.isFetching()).toBe(1);
  });

  endSession();

  expect(client.getQueryCache().getAll()).toEqual([]);
  expect(cancelled).toBe(true);
  expect(await fetching).toBe("cancelled");
  page.unmount();
});
