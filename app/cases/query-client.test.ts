import { expect, it } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";

it("makes a client of its own for every call on the server", () => {
  expect(getQueryClient()).not.toBe(getQueryClient());
});
