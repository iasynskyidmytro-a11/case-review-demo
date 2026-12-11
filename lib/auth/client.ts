import { createAuthClient } from "better-auth/client";
import { anonymousClient } from "better-auth/client/plugins";
import type { SignInFailure } from "@/lib/auth/failure";
import { endSession } from "@/lib/auth/session-end";
import { DEMO_CASE_PATH } from "@/lib/routes";

function makeClient() {
  return createAuthClient({ plugins: [anonymousClient()] });
}

let client: ReturnType<typeof makeClient> | undefined;

// Made on the first call. The library keeps the `fetch` it finds at that
// moment, so a test can put its own in place before.
function getClient() {
  client ??= makeClient();
  return client;
}

type Answer = { error: { status: number } | null };

async function failureOf(
  request: () => Promise<Answer>,
): Promise<SignInFailure | null> {
  try {
    const { error } = await request();
    if (error === null) return null;
    return error.status === 429 ? "too-many-attempts" : "failed";
  } catch {
    return "failed";
  }
}

// After a sign-in or a sign-out the browser loads the next page in full, so
// the server checks the new session and nothing of the old one stays in the
// memory of the page.

export function signInWithMicrosoft(): Promise<SignInFailure | null> {
  // The library itself sends the browser on to Microsoft.
  return failureOf(() =>
    getClient().signIn.social({
      provider: "microsoft",
      callbackURL: DEMO_CASE_PATH,
    }),
  );
}

export async function signInAsDemoUser(): Promise<SignInFailure | null> {
  const failure = await failureOf(() => getClient().signIn.anonymous());
  if (failure === null) window.location.assign(DEMO_CASE_PATH);
  return failure;
}

export async function signOut(): Promise<boolean> {
  const failure = await failureOf(() => getClient().signOut());
  if (failure === null) endSession();
  return failure === null;
}
