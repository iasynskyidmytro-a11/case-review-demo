"use client";

import { createContext, type ReactNode, use, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { signInWithMicrosoft } from "@/lib/auth/client";
import type { SignInFailure } from "@/lib/auth/failure";

type SignIn = () => Promise<SignInFailure | null>;

type Attempt = {
  running: string | null;
  start: (entry: string, signIn: SignIn) => void;
};

const AttemptContext = createContext<Attempt | null>(null);

const MESSAGES: Record<SignInFailure, string> = {
  cancelled: "Sign-in was cancelled. You can try again.",
  "too-many-attempts": "Too many attempts. Wait a few seconds and try again.",
  failed: "Sign-in did not work. Try again.",
};

type SignInFormProps = {
  failure: SignInFailure | null;
  children?: ReactNode;
};

export function SignInForm({
  failure: failureAtStart,
  children,
}: SignInFormProps) {
  const [running, setRunning] = useState<string | null>(null);
  const [failure, setFailure] = useState(failureAtStart);

  useEffect(() => {
    // Back from the page of Microsoft can bring this page out of the cache
    // of the browser as it was left: with a sign-in still running.
    function wake(event: PageTransitionEvent) {
      if (event.persisted) setRunning(null);
    }
    window.addEventListener("pageshow", wake);
    return () => {
      window.removeEventListener("pageshow", wake);
    };
  }, []);

  function start(entry: string, signIn: SignIn) {
    if (running !== null) return;
    setRunning(entry);
    setFailure(null);
    void signIn().then((result) => {
      // With no failure the browser is already leaving this page.
      if (result === null) return;
      setRunning(null);
      setFailure(result);
    });
  }

  return (
    <AttemptContext value={{ running, start }}>
      <div className="flex flex-col gap-3">
        <SignInEntry id="microsoft" signIn={signInWithMicrosoft}>
          Sign in with Microsoft
        </SignInEntry>
        {children}
      </div>
      <p aria-live="polite" className="sr-only">
        {running === null ? "" : "Signing in..."}
      </p>
      {failure === null ? null : (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-error bg-error-surface px-3 py-2 text-error"
        >
          {MESSAGES[failure]}
        </p>
      )}
    </AttemptContext>
  );
}

type SignInEntryProps = {
  id: string;
  signIn: SignIn;
  variant?: "primary" | "secondary";
  children: ReactNode;
};

export function SignInEntry({
  id,
  signIn,
  variant,
  children,
}: SignInEntryProps) {
  const attempt = use(AttemptContext);
  if (attempt === null) {
    throw new Error("SignInEntry must be inside SignInForm");
  }
  const { running, start } = attempt;

  return (
    <Button
      variant={variant}
      inactive={running !== null}
      onClick={() => {
        start(id, signIn);
      }}
      className="w-full"
    >
      {running === id ? "Signing in..." : children}
    </Button>
  );
}
