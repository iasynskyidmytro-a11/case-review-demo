import { environmentManager, QueryClient } from "@tanstack/react-query";

let browserClient: QueryClient | undefined;

// Kept on the server, a client would hand one visitor's cached answers to
// the next; in the browser it must outlive a render of the provider.
export function getQueryClient(): QueryClient {
  if (environmentManager.isServer()) return new QueryClient();
  browserClient ??= new QueryClient();
  return browserClient;
}
