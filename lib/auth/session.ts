import "server-only";
import { headers } from "next/headers";
import { type CurrentSession, getAuth } from "@/lib/auth/server";

export async function currentSession(): Promise<CurrentSession | null> {
  return getAuth().getSession(await headers());
}
