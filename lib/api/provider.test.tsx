// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { createApiClient } from "@/lib/api/client";
import { ApiClientProvider, useApiClient } from "@/lib/api/provider";

it("gives the page the client it was given", () => {
  const client = createApiClient({ baseUrl: "/v1" });

  const { result } = renderHook(() => useApiClient(), {
    wrapper: ({ children }) => (
      <ApiClientProvider client={client}>{children}</ApiClientProvider>
    ),
  });

  expect(result.current).toBe(client);
});

it("refuses to work with no provider above it", () => {
  // React reports the error of a render to the console as well.
  vi.spyOn(console, "error").mockImplementation(() => undefined);

  expect(() => renderHook(() => useApiClient())).toThrow(
    "useApiClient needs an ApiClientProvider above it.",
  );
});
