import { MutationObserver, onlineManager } from "@tanstack/react-query";
import { afterEach, expect, it } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";

afterEach(() => {
  onlineManager.setOnline(true);
});

it("makes a client of its own for every call on the server", () => {
  expect(getQueryClient()).not.toBe(getQueryClient());
});

it("sends a request and a change also when the browser says it has no network", async () => {
  onlineManager.setOnline(false);
  const client = getQueryClient();
  const change = new MutationObserver(client, {
    mutationFn: () => Promise.resolve("stored"),
  });

  const answered = await client.query({
    queryKey: ["case"],
    queryFn: () => Promise.resolve("the case"),
  });
  const changed = await change.mutate();

  expect(answered).toBe("the case");
  expect(changed).toBe("stored");
});
