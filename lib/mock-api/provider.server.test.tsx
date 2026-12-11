import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { ApiClient } from "@/lib/api/client";
import { useApiClient } from "@/lib/api/provider";
import { MockApiProvider } from "@/lib/mock-api/provider";

// Node.js has no `window`: a provider that reached for the session storage
// here would throw.
it("renders on the server without the session storage, and its client sends nothing there", async () => {
  const fetchOnTheServer = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchOnTheServer);
  const seen: ApiClient[] = [];
  function Probe() {
    seen.push(useApiClient());
    return <p>The case</p>;
  }

  const first = renderToString(
    <MockApiProvider sessionMark="session-one" signedInUser={null}>
      <Probe />
    </MockApiProvider>,
  );
  renderToString(
    <MockApiProvider sessionMark="session-two" signedInUser={null}>
      <Probe />
    </MockApiProvider>,
  );

  expect(first).toContain("The case");
  expect(seen[1]).not.toBe(seen[0]);
  await expect(seen[0].getCase("demo")).rejects.toBeInstanceOf(TypeError);
  expect(fetchOnTheServer).not.toHaveBeenCalled();
});
