import { environmentManager, QueryClient } from "@tanstack/react-query";

// By default the library asks three more times before it shows a failure,
// and sends nothing while the browser says it has no network. Here a
// failure is shown at once, and a request that cannot be sent fails: the
// mock needs no network.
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
