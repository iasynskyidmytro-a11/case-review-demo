import { environmentManager, QueryClient } from "@tanstack/react-query";

// A failure is shown at once, with a way to try again. By default the
// library first asks three more times, with a growing wait between them,
// and sends nothing while the browser says it has no network: it waits,
// and the page shows neither a request nor a failure. The mock needs no
// network, and a request to a server that cannot be sent has to fail.
function makeClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, networkMode: "always" },
      mutations: { networkMode: "always" },
    },
  });
}

let browserClient: QueryClient | undefined;

// Kept on the server, a client would hand one visitor's cached answers to
// the next; in the browser it must outlive a render of the provider.
export function getQueryClient(): QueryClient {
  if (environmentManager.isServer()) return makeClient();
  browserClient ??= makeClient();
  return browserClient;
}
