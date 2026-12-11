"use client";

import { type ReactNode, useMemo } from "react";
import { createApiClient } from "@/lib/api/client";
import { ApiClientProvider } from "@/lib/api/provider";
import { MockApiProvider } from "@/lib/mock-api/provider";

function ServerApiProvider({
  baseUrl,
  children,
}: {
  baseUrl: string;
  children: ReactNode;
}) {
  const client = useMemo(() => createApiClient({ baseUrl }), [baseUrl]);
  return <ApiClientProvider client={client}>{children}</ApiClientProvider>;
}

export function ApiProvider({
  apiBaseUrl,
  sessionMark,
  signedInUser,
  children,
}: {
  apiBaseUrl: string | undefined;
  sessionMark: string;
  signedInUser: ReactNode;
  children: ReactNode;
}) {
  if (apiBaseUrl === undefined) {
    return (
      <MockApiProvider sessionMark={sessionMark} signedInUser={signedInUser}>
        {children}
      </MockApiProvider>
    );
  }
  return <ServerApiProvider baseUrl={apiBaseUrl}>{children}</ServerApiProvider>;
}
