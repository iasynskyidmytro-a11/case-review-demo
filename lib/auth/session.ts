import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { type CurrentSession, getAuth } from "@/lib/auth/server";

export const currentSession = cache(
  async (): Promise<CurrentSession | null> => {
    // The headers are asked for before the settings are read. A build tries
    // to render a page ahead and stops at this call; in the other order it
    // would first read the settings, which a build does not have, and fail.
    const requestHeaders = await headers();
    return getAuth().getSession(requestHeaders);
  },
);
