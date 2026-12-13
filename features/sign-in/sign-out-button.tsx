"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/client";

export function SignOutButton() {
  const [state, setState] = useState<"idle" | "running" | "failed">("idle");

  function leave() {
    if (state === "running") return;
    setState("running");
    void signOut().then((done) => {
      // After a sign-out that worked the browser is already leaving.
      if (!done) setState("failed");
    });
  }

  return (
    <>
      <Button variant="ghost" inactive={state === "running"} onClick={leave}>
        {state === "running" ? "Signing out..." : "Sign out"}
      </Button>
      {state === "failed" ? (
        <p
          role="alert"
          className="w-full rounded-lg bg-error-surface px-3 py-1 text-right text-sm text-error"
        >
          Sign-out did not work. Try again.
        </p>
      ) : null}
    </>
  );
}
