"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect } from "react";
import { getQueryClient } from "@/app/cases/query-client";
import { onSessionEnd } from "@/lib/auth/session-end";

export function QueryProvider({ children }: { children: ReactNode }) {
  const client = getQueryClient();

  useEffect(
    () =>
      onSessionEnd(() => {
        client.clear();
      }),
    [client],
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
